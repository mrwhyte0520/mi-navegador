// Proceso principal: arranque, ventana y comunicación con la interfaz.
const { app, BrowserWindow, ipcMain, session, shell, screen, nativeTheme, Menu, dialog, nativeImage } = require("electron");
const { pathToFileURL } = require("url");
const path = require("path");
const fs = require("fs");
const { spawn } = require("child_process");

// Los datos siempre en la misma carpeta (desarrollo e instalado)
// (MI_NAVEGADOR_DATOS permite probar con otra carpeta sin tocar la tuya)
app.setPath("userData", process.env.MI_NAVEGADOR_DATOS || path.join(app.getPath("appData"), "mi-navegador"));

// Identificarse como Chrome normal: algunas webs (p. ej. el inicio de sesión de Google)
// bloquean a los navegadores que dicen "Electron" en su identificación.
const versionChrome = process.versions.chrome.split(".")[0];
app.userAgentFallback =
  `Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${versionChrome}.0.0.0 Safari/537.36`;

// Medir el arranque: MI_NAVEGADOR_TIEMPOS=1 escribe en la consola cuánto tarda cada paso
const marcarTiempo = process.env.MI_NAVEGADOR_TIEMPOS
  ? (que) => console.log(`[tiempo] ${(performance.now() / 1000).toFixed(2)}s ${que}`)
  : () => {};
marcarTiempo("inicio");
const datos = require("./datos");
const marcadores = require("./marcadores");
const permisos = require("./permisos");
const descargas = require("./descargas");
const bloqueador = require("./bloqueador");
const vpn = require("./vpn");
const pestanas = require("./pestanas");
const actualizador = require("./actualizador");
const sugerencias = require("./sugerencias");
const contrasenas = require("./contrasenas");
const medios = require("./medios");

const cfg = datos.cargarConfig();
const coloresPropios = cfg.colores || {};
let win = null;
let sesPrivada = null;

// =====================================================
//  TEMA (claro / oscuro / el de Windows)
// =====================================================
const ALTO_BARRA = 40;
function calcularTema() {
  const elegido = datos.obtenerAjustes().tema ?? cfg.tema ?? "claro";
  // También lo ven las webs (prefers-color-scheme), como en Chrome
  nativeTheme.themeSource = elegido === "sistema" ? "system" : elegido === "oscuro" ? "dark" : "light";
  cfg.temaElegido = elegido;
  cfg.temaEfectivo = nativeTheme.shouldUseDarkColors ? "oscuro" : "claro";
  cfg.colores = datos.colores({ colores: coloresPropios }, cfg.temaEfectivo);
  // Fondo de la barra: "pintura" (de serie), "imagen" (una tuya) o "liso"
  const f = datos.obtenerAjustes().fondo || {};
  const archivo = f.archivo && datos.ruta(f.archivo);
  const hayImagen = !!archivo && fs.existsSync(archivo);
  cfg.fondo = {
    tipo: f.tipo === "imagen" && !hayImagen ? "pintura" : f.tipo || "pintura",
    url: hayImagen ? pathToFileURL(archivo).href + "?v=" + (f.v || 0) : null,
  };
}
// Reduce la imagen de fondo al tamaño de la pantalla más grande: una foto 8K
// ocupa ~127 MB de memoria una vez abierta; a tamaño de pantalla, unas 4-5 veces menos
function optimizarImagen(origen, destino) {
  const img = nativeImage.createFromPath(origen);
  if (img.isEmpty()) return false; // formato que no se puede reducir (p. ej. webp/avif): se copia tal cual
  const { width: iw, height: ih } = img.getSize();
  let W = 0, H = 0;
  for (const d of screen.getAllDisplays()) {
    W = Math.max(W, Math.round(d.size.width * d.scaleFactor));
    H = Math.max(H, Math.round(d.size.height * d.scaleFactor));
  }
  const k = Math.max(W / iw, H / ih); // lo justo para seguir cubriendo toda la ventana
  const final = k < 1 ? img.resize({ width: Math.round(iw * k), height: Math.round(ih * k), quality: "best" }) : img;
  fs.writeFileSync(destino, final.toJPEG(90));
  return true;
}

// La imagen que ya tenías elegida: se reduce una vez si es más grande que la pantalla
function optimizarImagenGuardada() {
  const f = datos.obtenerAjustes().fondo;
  if (!f?.archivo || f.optimizada) return;
  const archivo = datos.ruta(f.archivo);
  if (!fs.existsSync(archivo)) return;
  try {
    const tmp = datos.ruta("fondo-tmp.jpg");
    if (optimizarImagen(archivo, tmp)) {
      fs.renameSync(tmp, datos.ruta("fondo.jpg"));
      if (f.archivo !== "fondo.jpg") fs.rmSync(archivo, { force: true });
      f.archivo = "fondo.jpg";
    }
    f.optimizada = true;
    f.v = Date.now();
    datos.guardarAjustes();
  } catch (err) {
    console.error("No se pudo optimizar la imagen de fondo:", err.message);
  }
}

// Botones de Windows: blancos sobre una imagen, del color del texto si no
const colorSimbolos = () => (cfg.fondo.tipo === "imagen" ? "#ffffff" : cfg.colores.texto);
const datosTema = () => ({ colores: cfg.colores, tema: cfg.temaEfectivo, elegido: cfg.temaElegido, fondo: cfg.fondo });
calcularTema();

function aplicarTema() {
  const antes = cfg.temaEfectivo + JSON.stringify(cfg.colores) + JSON.stringify(cfg.fondo);
  calcularTema();
  enviar("tema", datosTema());
  if (antes === cfg.temaEfectivo + JSON.stringify(cfg.colores) + JSON.stringify(cfg.fondo)) return;
  if (win && !win.isDestroyed()) {
    win.setBackgroundColor(cfg.colores.fondo);
    win.setTitleBarOverlay({ color: "#00000000", symbolColor: colorSimbolos(), height: ALTO_BARRA });
  }
  pestanas.refrescarTema();
}
nativeTheme.on("updated", () => { if (cfg.temaElegido === "sistema") aplicarTema(); });

// =====================================================
//  UNA SOLA INSTANCIA (abrir otra vez = pestaña nueva en la ventana existente)
// =====================================================
const urlDeArgumentos = (argv) => argv.find((a) => /^https?:\/\//i.test(a));
const instanciaPrincipal = app.requestSingleInstanceLock();
if (!instanciaPrincipal) {
  app.quit();
} else {
  app.on("second-instance", (_e, argv) => {
    if (!win) return;
    if (win.isMinimized()) win.restore();
    win.show();
    win.focus();
    pestanas.nueva({ url: urlDeArgumentos(argv) });
  });
}

const enviar = (canal, d) => { if (win && !win.isDestroyed()) win.webContents.send(canal, d); };

// =====================================================
//  SESIONES (normal y privada)
// =====================================================
function configurarSesiones() {
  sesPrivada = session.fromPartition("privada"); // sin "persist:": vive solo en memoria
  for (const [ses, privada] of [[session.defaultSession, false], [sesPrivada, true]]) {
    permisos.registrarSesion(ses, privada);
    descargas.registrarSesion(ses);
    vpn.registrarSesion(ses);
    bloqueador.registrarSesion(ses);
    medios.registrarSesion(ses);
  }
  contrasenas.registrarSesion(session.defaultSession); // nunca en la privada
  permisos.setBuscarPestana((wc) => pestanas.porWebContents(wc));
  permisos.onCambio(() => enviar("permisos", permisos.pendientes()));
  descargas.onCambio((lista) => enviar("descargas", lista));
  descargas.onTerminada((d) => enviar("descarga-terminada", d));
  marcadores.onCambio(() => enviar("marcadores", marcadores.todos()));
  vpn.onCambioPolitica(() => pestanas.actualizarWebRTC());
}

// =====================================================
//  VPN
// =====================================================
let estadoVpn = { nombre: null, estado: "apagada", info: null, progreso: null };
let colaVpn = Promise.resolve();
const enviarVpn = () => enviar("vpn", estadoVpn);

function conectarVpn(nombre, recargar = true, { rapido = false } = {}) {
  colaVpn = colaVpn.then(async () => {
    const servidor = (cfg.vpn || []).find((s) => s.nombre === nombre) || null;
    const aj = datos.obtenerAjustes();
    aj.vpn = servidor?.nombre ?? null;
    datos.guardarAjustes();
    estadoVpn = { nombre: aj.vpn, estado: servidor ? "conectando" : "apagada", info: null, progreso: null };
    enviarVpn();
    const r = await vpn.conectar(servidor, (pct) => { estadoVpn.progreso = pct; enviarVpn(); }, { comprobar: !rapido });
    estadoVpn.estado = !servidor ? "apagada" : r.ok ? "conectada" : "error";
    estadoVpn.info = servidor && !r.pendiente ? r : null;
    enviarVpn();
    if (recargar) pestanas.recargarTodas();
    // Arranque rápido: la IP se mira después, sin hacer esperar a las páginas
    if (servidor && r.pendiente) {
      vpn.comprobarIp().then((info) => {
        if (estadoVpn.nombre !== servidor.nombre) return;
        estadoVpn.info = info;
        estadoVpn.estado = info.ok ? "conectada" : "error";
        enviarVpn();
      });
    }
  });
  return colaVpn;
}

// =====================================================
//  VENTANA
// =====================================================
function posicionVisible(v) {
  if (v?.x == null) return false;
  return screen.getAllDisplays().some(({ workArea: a }) =>
    v.x < a.x + a.width - 100 && v.x + v.width > a.x + 100 && v.y >= a.y - 10 && v.y < a.y + a.height - 100);
}

function crearVentana() {
  const aj = datos.obtenerAjustes();
  const v = aj.ventana || {};
  const icono = path.join(__dirname, "..", "paginas", "logo.png"); // también dentro del programa instalado
  win = new BrowserWindow({
    width: v.width || 1360,
    height: v.height || 860,
    ...(posicionVisible(v) ? { x: v.x, y: v.y } : {}),
    minWidth: 720,
    minHeight: 480,
    show: false,
    title: cfg.nombre,
    backgroundColor: cfg.colores.fondo,
    ...(fs.existsSync(icono) ? { icon: icono } : {}),
    titleBarStyle: "hidden",
    // Botones de Windows sobre fondo transparente (se ve la barra de detrás)
    titleBarOverlay: { color: "#00000000", symbolColor: colorSimbolos(), height: ALTO_BARRA },
    webPreferences: {
      preload: path.join(__dirname, "..", "ui", "preload.js"),
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
      spellcheck: false,
    },
  });
  if (v.maximizada) win.maximize();
  win.once("ready-to-show", () => { marcarTiempo("ventana visible"); win.show(); });
  win.loadFile(path.join(__dirname, "..", "ui", "index.html"));

  // La interfaz no puede navegar a otro sitio, abrir ventanas ni hacer zoom
  const ui = win.webContents;
  ui.on("will-navigate", (e) => e.preventDefault());
  ui.setWindowOpenHandler(() => ({ action: "deny" }));
  ui.setVisualZoomLevelLimits(1, 1);
  ui.on("before-input-event", (e, input) => { if (pestanas.atajo(input)) e.preventDefault(); });

  win.on("close", () => {
    pestanas.guardarSesionYa();
    aj.ventana = { ...win.getNormalBounds(), maximizada: win.isMaximized() };
    datos.guardarAjustes();
    datos.guardarPendientes();
  });

  pestanas.iniciar({ ventana: win, config: cfg, sesionPrivada: sesPrivada, enviar });
  contrasenas.iniciar({
    ventana: win,
    porWebContents: (wc) => pestanas.porWebContents(wc),
    enviar,
    abrirGestor: () => enviar("abrir-panel", "contrasenas"),
  });
  sugerencias.iniciar({
    ventana: win, cfg,
    pestanas: () => { const e = pestanas.estado(); return e.pestanas.map((p) => ({ ...p, activa: p.id === e.activa })); },
    marcadores: () => marcadores.todos(),
    ajustes: () => datos.obtenerAjustes(),
    elegir: (item) => {
      if (item.tipo === "pestana") pestanas.activar(item.id);
      else pestanas.navegar(item.url || item.texto);
      enviar("soltar-direccion");
    },
  });
  for (const ev of ["resize", "move", "blur"]) win.on(ev, () => sugerencias.ocultar());
}

// =====================================================
//  ÓRDENES DE LA INTERFAZ
// =====================================================
function datosIniciales() {
  const aj = datos.obtenerAjustes();
  return {
    config: {
      nombre: cfg.nombre,
      ...datosTema(),
      vpn: (cfg.vpn || []).map((s) => ({ nombre: s.nombre, detalle: s.tor ? "Integrado · red Tor" : s.proxy.replace(/^\w+:\/\//, "") })),
    },
    estado: pestanas.estado(),
    favicons: pestanas.favicons(),
    marcadores: marcadores.todos(),
    descargas: descargas.lista(),
    permisos: permisos.pendientes(),
    vpn: estadoVpn,
    ajustes: {
      restaurar: aj.restaurar ?? cfg.restaurarPestanas,
      dormirMin: aj.dormirMin ?? cfg.dormirPestanasMinutos,
      sugerenciasRed: aj.sugerenciasRed ?? true,
      borrarAlCerrar: !!aj.borrarAlCerrar,
      mantenerSitios: aj.mantenerSitios || [],
      pipAuto: aj.pipAuto ?? true,
      bloquearAutoplay: aj.bloquearAutoplay ?? true,
    },
    versiones: { app: app.getVersion(), electron: process.versions.electron, chromium: process.versions.chrome },
  };
}

const ACCIONES = {
  inicial: datosIniciales,
  nueva: (d) => { pestanas.nueva({ url: d?.url, privada: !!d?.privada }); },
  cerrar: (id) => pestanas.cerrar(id),
  activar: (id) => pestanas.activar(id),
  mover: ({ id, indice }) => pestanas.mover(id, indice),
  reabrir: () => pestanas.reabrir(),
  navegar: (texto) => pestanas.navegar(String(texto)),
  abrir: (url) => pestanas.abrirEnActual(String(url)),
  atras: () => pestanas.atras(),
  adelante: () => pestanas.adelante(),
  recargar: () => pestanas.recargar(),
  detener: () => pestanas.detener(),
  inicio: () => pestanas.inicio(),
  zoom: (paso) => pestanas.zoomActual(paso),
  buscar: (d) => pestanas.buscar(d || {}),
  silenciar: (id) => pestanas.silenciar(id),
  marcador: () => pestanas.alternarMarcador(),
  "menu-favorito": (url) => pestanas.menuFavorito(url),
  "menu-pestana": (id) => pestanas.menuPestana(id),
  area: (r) => pestanas.setArea(r),
  "marcadores-importar": (lista) => marcadores.importar(lista),
  descarga: ({ id, que }) => descargas.accion(id, que),
  "descargas-limpiar": () => descargas.limpiar(),
  permiso: ({ id, permitir, recordar }) => permisos.responder(id, permitir, recordar),
  "permisos-guardados": () => permisos.listaGuardados(),
  "permiso-olvidar": ({ origen, clave }) => permisos.olvidar(origen, clave),
  vpn: (nombre) => { conectarVpn(nombre); },
  "vpn-ip": () => vpn.comprobarIp(),
  bloqueo: (activo) => {
    bloqueador.setActivo(!!activo);
    datos.obtenerAjustes().bloqueo = !!activo;
    datos.guardarAjustes();
    pestanas.recargarActiva();
  },
  ajuste: ({ clave, valor }) => {
    if (!["restaurar", "dormirMin", "tema", "sugerenciasRed", "borrarAlCerrar", "pipAuto", "bloquearAutoplay"].includes(clave)) return;
    if (clave === "tema" && !["claro", "oscuro", "sistema"].includes(valor)) return;
    datos.obtenerAjustes()[clave] = valor;
    datos.guardarAjustes();
    if (clave === "tema") aplicarTema();
  },
  menu: (pos) => menuPrincipal(pos),
  rendimiento: () => pestanas.rendimiento(),
  sugerir: (d) => {
    const e = pestanas.estado();
    return sugerencias.sugerir({ ...d, privada: !!e.pestanas.find((p) => p.id === e.activa)?.privada });
  },
  "sugerencia-mover": (paso) => sugerencias.mover(paso > 0 ? 1 : -1),
  "sugerencia-elegir": () => sugerencias.elegir(),
  "sugerencias-ocultar": () => sugerencias.ocultar(),
  fijar: (id) => pestanas.fijar(id),
  "contrasena-responder": (d) => contrasenas.responder(d || {}),
  contrasenas: () => contrasenas.gestion(),
  "contrasena-copiar": (id) => contrasenas.copiar(String(id)),
  "contrasena-borrar": (id) => contrasenas.borrar(String(id)),
  "contrasena-nunca-quitar": (origen) => contrasenas.quitarNunca(String(origen)),
  // Sitios cuya sesión se mantiene aunque se borren los datos al cerrar
  "mantener-sitio": ({ sitio, quitar }) => {
    const h = String(sitio || "").toLowerCase().replace(/^www\./, "").trim();
    if (!/^[a-z0-9.-]+\.[a-z]{2,}$/.test(h)) return datos.obtenerAjustes().mantenerSitios || [];
    const aj = datos.obtenerAjustes();
    const lista = new Set(aj.mantenerSitios || []);
    if (quitar) lista.delete(h); else lista.add(h);
    aj.mantenerSitios = [...lista].sort();
    datos.guardarAjustes();
    return aj.mantenerSitios;
  },
  "imagen-en-imagen": () => pestanas.imagenEnImagen(),
  captura: (modo) => { pestanas.capturar(undefined, ["visible", "completa", "recortar"].includes(modo) ? modo : "visible").catch(() => {}); },
  "menu-captura": ({ x, y } = {}) => Menu.buildFromTemplate(pestanas.menuCaptura()).popup({ window: win, x: Math.round(x ?? 0), y: Math.round(y ?? ALTO_BARRA) }),
  medio: ({ id, que } = {}) => pestanas.accionMedio(id, String(que)),
  "menu-volumen": (d) => pestanas.menuVolumen(d || {}),
  // Código QR de la página actual (para abrirla en el móvil)
  qr: async () => {
    const e = pestanas.estado();
    const p = e.pestanas.find((x) => x.id === e.activa);
    if (!p || !/^https?:\/\//i.test(p.url)) return { error: "Esta página no tiene una dirección que se pueda abrir en otro dispositivo." };
    try {
      const imagen = await require("qrcode").toDataURL(p.url, { margin: 1, width: 480, errorCorrectionLevel: "M", color: { dark: "#111111", light: "#ffffff" } });
      return { url: p.url, titulo: p.titulo, imagen };
    } catch {
      return { url: p.url, titulo: p.titulo, error: "La dirección es demasiado larga para un código QR." };
    }
  },
  "copiar-texto": (t) => { require("electron").clipboard.writeText(String(t).slice(0, 10000)); },
  "captura-abrir": (que) => pestanas.abrirCaptura(que),
  "bloqueo-sitio": () => {
    const e = pestanas.estado();
    const p = e.pestanas.find((x) => x.id === e.activa);
    if (p) bloqueador.alternarSitio(p.url);
    pestanas.recargarActiva();
  },
  "actualizacion-estado": () => actualizador.estado(),
  "actualizacion-buscar": () => actualizador.buscar(),
  "actualizacion-instalar": () => actualizador.instalar(),
  dividir: (id) => pestanas.dividir(id ?? undefined),
  lectura: () => pestanas.lectura(),
  traducir: () => pestanas.traducir(),
  "dormir-fondo": () => pestanas.dormirFondo(),
  fondo: (tipo) => {
    if (!["pintura", "imagen", "liso"].includes(tipo)) return;
    const aj = datos.obtenerAjustes();
    if (tipo === "imagen" && !cfg.fondo.url) return ACCIONES["fondo-elegir"]();
    aj.fondo = { ...(aj.fondo || {}), tipo };
    datos.guardarAjustes();
    aplicarTema();
  },
  // Elige una imagen tuya (p. ej. un fondo de anime) para la barra y la pestaña nueva
  "fondo-elegir": async () => {
    const r = await dialog.showOpenDialog(win, {
      title: "Elige una imagen de fondo",
      properties: ["openFile"],
      filters: [{ name: "Imágenes", extensions: ["jpg", "jpeg", "png", "webp", "gif", "avif"] }],
    });
    if (r.canceled || !r.filePaths[0]) return;
    const origen = r.filePaths[0];
    const ext = path.extname(origen).toLowerCase();
    if (fs.statSync(origen).size > 30 * 1024 * 1024) return;
    const aj = datos.obtenerAjustes();
    const tmp = datos.ruta("fondo-tmp" + ext);
    const reducida = optimizarImagen(origen, tmp);
    if (!reducida) fs.copyFileSync(origen, tmp);
    const nombre = reducida ? "fondo.jpg" : "fondo" + ext;
    for (const viejo of fs.readdirSync(app.getPath("userData")).filter((n) => /^fondo\.\w+$/.test(n))) {
      fs.rmSync(datos.ruta(viejo), { force: true });
    }
    fs.renameSync(tmp, datos.ruta(nombre));
    aj.fondo = { tipo: "imagen", archivo: nombre, v: Date.now(), optimizada: true };
    datos.guardarAjustes();
    aplicarTema();
  },
  "borrar-datos": async () => {
    await session.defaultSession.clearStorageData();
    await session.defaultSession.clearCache();
    await session.defaultSession.clearAuthCache();
    return true;
  },
  // Siempre con el Bloc de notas: en Windows, abrir un .js "normal" lo EJECUTA (Windows Script Host)
  "editar-config": () => {
    const archivo = datos.prepararConfigUsuario();
    if (process.platform === "win32") spawn("notepad.exe", [archivo], { detached: true, stdio: "ignore" }).unref();
    else shell.showItemInFolder(archivo);
  },
  reiniciar: () => { app.relaunch(); app.quit(); },
};

// Menú "⋯" de la barra
function menuPrincipal({ x, y } = {}) {
  const sep = { type: "separator" };
  const atajo = (a) => ({ accelerator: a, registerAccelerator: false });
  const panel = (n) => () => enviar("abrir-panel", n);
  const est = pestanas.estado();
  const activa = est.pestanas.find((p) => p.id === est.activa);
  const zoomActual = activa?.zoom || 100;
  const favoritos = marcadores.todos();
  const tema = (valor, label) => ({
    label, type: "radio", checked: cfg.temaElegido === valor,
    click: () => ACCIONES.ajuste({ clave: "tema", valor }),
  });
  Menu.buildFromTemplate([
    { label: "Nueva pestaña", ...atajo("Ctrl+T"), click: () => pestanas.nueva() },
    { label: "Nueva pestaña privada", ...atajo("Ctrl+Shift+N"), click: () => pestanas.nueva({ privada: true }) },
    { label: "Reabrir pestaña cerrada", ...atajo("Ctrl+Shift+T"), click: () => pestanas.reabrir() },
    sep,
    {
      label: "Favoritos",
      submenu: favoritos.length
        ? favoritos.map((m) => ({ label: (m.titulo || m.url).slice(0, 60).replace(/&/g, "&&"), click: () => pestanas.abrirEnActual(m.url) }))
        : [{ label: "Pulsa la estrella para guardar una página", enabled: false }],
    },
    { label: est.dividida ? "Quitar pantalla dividida" : "Pantalla dividida", ...atajo("Ctrl+Shift+S"), click: () => pestanas.dividir() },
    { label: activa?.leyendo ? "Salir del modo lectura" : "Modo lectura", ...atajo("F9"), enabled: !!(activa?.legible || activa?.leyendo), click: () => pestanas.lectura() },
    { label: "Traducir página al español", enabled: /^https?:/.test(activa?.url || ""), click: () => pestanas.traducir() },
    sep,
    { label: "Descargas", ...atajo("Ctrl+J"), click: panel("descargas") },
    { label: "Contraseñas", click: panel("contrasenas") },
    { label: "VPN", click: panel("vpn") },
    { label: "Bloqueador de anuncios", click: panel("escudo") },
    sep,
    {
      label: `Zoom (${zoomActual} %)`,
      submenu: [
        { label: "Ampliar", ...atajo("Ctrl+Plus"), click: () => pestanas.zoomActual(1) },
        { label: "Reducir", ...atajo("Ctrl+-"), click: () => pestanas.zoomActual(-1) },
        { label: "Tamaño normal", ...atajo("Ctrl+0"), click: () => pestanas.zoomActual(0) },
      ],
    },
    { label: "Buscar en la página", ...atajo("Ctrl+F"), click: () => { win.webContents.focus(); enviar("abrir-buscar"); } },
    { label: "Imprimir…", ...atajo("Ctrl+P"), click: () => pestanas.imprimir() },
    { label: "Captura de pantalla", submenu: pestanas.menuCaptura() },
    { label: "Código QR de la página", enabled: /^https?:/.test(activa?.url || ""), click: panel("qr") },
    { label: "Imagen en imagen (vídeo)", click: () => pestanas.imagenEnImagen() },
    { label: "Pantalla completa", ...atajo("F11"), click: () => win.setFullScreen(!win.isFullScreen()) },
    sep,
    { label: "Tema", submenu: [tema("claro", "Claro"), tema("oscuro", "Oscuro"), tema("sistema", "Sistema")] },
    { label: "Ajustes", click: panel("ajustes") },
  ]).popup({ window: win, x: Math.round(x ?? 0), y: Math.round(y ?? ALTO_BARRA) });
}

const RESPONDEN = new Set(["inicial", "qr", "contrasenas", "contrasena-copiar", "mantener-sitio", "actualizacion-estado", "sugerencia-mover", "sugerencia-elegir", "vpn-ip", "permisos-guardados", "borrar-datos", "rendimiento", "dormir-fondo"]);

ipcMain.handle("ui", (e, { tipo, datos: d }) => {
  if (!win || e.sender !== win.webContents) return; // solo la interfaz puede dar órdenes
  const fn = ACCIONES[tipo];
  if (!fn) return undefined;
  const r = fn(d);
  // Solo estas órdenes devuelven datos (el resto puede devolver objetos internos que no se pueden enviar)
  return RESPONDEN.has(tipo) ? r : undefined;
});

// =====================================================
//  ARRANQUE
// =====================================================
app.whenReady().then(async () => {
  if (!instanciaPrincipal) return;
  marcarTiempo("electron listo");
  optimizarImagenGuardada();
  calcularTema();
  marcadores.iniciar(cfg.marcadoresIniciales || []);
  configurarSesiones();
  crearVentana();

  // Las pestañas aparecen ya, pero ninguna web se carga hasta tener los filtros
  // del bloqueador y la VPN (si estaba activada): así tu IP real nunca se filtra
  const aj = datos.obtenerAjustes();
  pestanas.esperar(true);
  const url = urlDeArgumentos(process.argv);
  const restaurada = pestanas.restaurar();
  if (url || !restaurada) pestanas.nueva({ url });
  marcarTiempo("pestañas visibles");

  await Promise.all([
    bloqueador.iniciar({ activo: aj.bloqueo ?? true, alBloquear: (id) => pestanas.bloqueado(id) })
      .catch((err) => console.error("No se pudo iniciar el bloqueador:", err.message)),
    aj.vpn ? conectarVpn(aj.vpn, false, { rapido: true }) : null,
  ]);

  marcarTiempo("bloqueador y VPN listos");
  actualizador.iniciar((e) => enviar("actualizacion", e));

  pestanas.esperar(false);
  marcarTiempo("cargando páginas");
  pestanas.alCargarPrimera?.(() => marcarTiempo("primera página cargada"));
});

app.on("window-all-closed", () => app.quit());

// Al cerrar: borrar cookies y datos de las webs (si lo has activado), menos los sitios que mantienes
let limpiezaHecha = false;
app.on("before-quit", (e) => {
  const aj = datos.obtenerAjustes();
  if (limpiezaHecha || !aj.borrarAlCerrar) return;
  e.preventDefault();
  limpiezaHecha = true;
  const mantener = (aj.mantenerSitios || []).flatMap((h) =>
    ["https://", "http://"].flatMap((esq) => [esq + h, esq + "www." + h]));
  const ses = session.defaultSession;
  const limpiar = Promise.all([
    ses.clearData({
      dataTypes: ["cookies", "localStorage", "indexedDB", "serviceWorkers", "fileSystems", "webSQL", "backgroundFetch", "cache"],
      ...(mantener.length ? { excludeOrigins: mantener } : {}),
    }),
    ses.clearCache(),
    ses.clearAuthCache(),
  ]);
  // Como mucho 5 segundos: nunca impedir que el navegador se cierre
  Promise.race([limpiar, new Promise((r) => setTimeout(r, 5000))])
    .catch((err) => console.error("No se pudieron borrar los datos al cerrar:", err.message))
    .finally(() => app.quit());
});
