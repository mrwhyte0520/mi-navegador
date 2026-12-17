// Gestor de pestañas. Cada pestaña es un WebContentsView (más rápido y estable que <webview>).
// Solo la pestaña activa está dentro de la ventana; las demás siguen vivas fuera de ella
// o "dormidas" (sin proceso, para ahorrar memoria) hasta que se vuelven a abrir.
const { app, WebContentsView, session, Menu, clipboard } = require("electron");
const os = require("os");
const path = require("path");
const fs = require("fs");
const { pathToFileURL } = require("url");
const datos = require("./datos");
const marcadores = require("./marcadores");
const permisos = require("./permisos");
const vpn = require("./vpn");
const bloqueador = require("./bloqueador");
const medios = require("./medios");
const capturas = require("./capturas");
const { paginaError } = require("./pagina-error");
const { paginaLectura } = require("./pagina-lectura");

// Modo lectura (Readability, el mismo motor que Firefox). Se ejecuta en un "mundo aislado":
// la página no puede ver ni tocar este código.
const MUNDO_AISLADO = 1001;
const leerModulo = (n) => fs.readFileSync(require.resolve("@mozilla/readability/" + n), "utf8");
let JS_LEGIBLE = null; // pequeño: se usa en cada página para saber si tiene artículo
let JS_LECTOR = null;  // grande: solo al pulsar el botón

const URL_NUEVA = pathToFileURL(path.join(__dirname, "..", "paginas", "nueva.html")).href;
// (también reconoce la de otra copia del programa, p. ej. la instalada frente a la de desarrollo)
const esNueva = (url) => (url || "").startsWith(URL_NUEVA) || /^file:.*\/paginas\/nueva\.html(#|$)/i.test(url || "");
const NIVELES_ZOOM = [0.25, 0.33, 0.5, 0.67, 0.75, 0.8, 0.9, 1, 1.1, 1.25, 1.5, 1.75, 2, 2.5, 3, 4, 5];

let win = null;
let cfg = null;
let sesPrivada = null;
let enviarUI = () => {};

const pestanas = [];
const cerradas = []; // para Ctrl+Mayús+T
let activaId = null;
let avisoPrimera = null; // para medir el arranque
let enEspera = false; // al arrancar: aún no hay VPN/bloqueador, no se carga ninguna web
let par = null; // pantalla dividida: { a, b } = ids de las dos pestañas (a la izquierda)
let siguienteId = 1;
let area = { x: 0, y: 0, width: 800, height: 600 };
let pantallaCompleta = false;

const porId = (id) => pestanas.find((p) => p.id === id);
const actual = () => porId(activaId);
const ajustes = () => datos.obtenerAjustes();

function iniciar(opciones) {
  ({ ventana: win, config: cfg, sesionPrivada: sesPrivada, enviar: enviarUI } = opciones);
  setInterval(revisarDormidas, 60 * 1000);
  win.on("resize", () => { if (pantallaCompleta) ajustarVista(); });

  // En segundo plano: si la ventana pasa 5 minutos minimizada, se duermen las pestañas
  // de fondo (Chromium ya frena las páginas ocultas; así además se libera su memoria)
  let temporizadorMin = null;
  win.on("minimize", () => {
    clearTimeout(temporizadorMin);
    temporizadorMin = setTimeout(dormirFondo, 5 * 60 * 1000);
  });
  for (const ev of ["restore", "show", "focus"]) win.on(ev, () => clearTimeout(temporizadorMin));
  win.on("resize", () => capturas.cerrarEditor());

  medios.iniciar({
    ventana: win, porWebContents, lista: () => pestanas, visibles, cambio, silenciar,
  });
  capturas.iniciar({ ventana: win, enviar: (c, d) => enviarUI(c, d) });
}

// =====================================================
//  ESTADO → INTERFAZ
// =====================================================
let estadoProgramado = false;
function cambio(guardar = true) {
  if (!estadoProgramado) {
    estadoProgramado = true;
    setTimeout(() => { estadoProgramado = false; enviarUI("estado", estado()); }, 16);
  }
  if (guardar) datos.guardarJSON("sesion.json", datosSesion, 1500);
}

function estado() {
  const p = actual();
  return {
    activa: activaId,
    pantallaCompleta,
    esperando: enEspera,
    par: par ? [par.a, par.b] : null,
    dividida: visibles().length === 2,
    marcado: !!p && marcadores.es(p.url),
    bloqueoActivo: bloqueador.estaActivo(),
    bloqueadosTotal: bloqueador.total(),
    bloqueoSitio: !!p && !bloqueador.excluido(p.lector?.url || p.url),
    sitio: p ? bloqueador.sitio(p.lector?.url || p.url) : "",
    medio: medios.estado(),
    pestanas: pestanas.map((x) => ({
      id: x.id, privada: x.privada, url: x.error?.url || x.lector?.url || x.url, titulo: x.titulo,
      cargando: x.cargando, dormida: x.dormida, audible: x.audible, silenciada: x.silenciada,
      bloqueados: x.bloqueados, zoom: x.zoom, puedeAtras: x.puedeAtras, puedeAdelante: x.puedeAdelante,
      error: !!x.error, nueva: esNueva(x.url),
      fijada: !!x.fijada, leyendo: !!x.lector, legible: !!x.legible, traducible: traducible(x),
      volumen: x.volumen ?? 1,
    })),
  };
}

// Los iconos van aparte (son grandes y cambian poco)
const enviarFavicon = (p) => enviarUI("favicon", { id: p.id, favicon: p.favicon });
const favicons = () => pestanas.filter((p) => p.favicon).map((p) => ({ id: p.id, favicon: p.favicon }));

// =====================================================
//  CREAR / DORMIR / DESPERTAR
// =====================================================
function resolverUrl(url, privada) {
  if (url !== "nueva") return url;
  const d = { m: marcadores.todos(), b: cfg.buscador, c: cfg.colores, t: cfg.temaEfectivo, privada };
  // Imagen de fondo: la página sabe dónde empieza dentro de la ventana para continuar la de la barra
  if (!privada && cfg.fondo?.tipo === "imagen" && cfg.fondo.url) { d.f = cfg.fondo.url; d.o = area.y; }
  return URL_NUEVA + "#" + encodeURIComponent(JSON.stringify(d));
}

function nueva({ url, privada = false, activar: activarla = true, posicion, historial, indice, titulo, favicon, dormida = false, fijada = false } = {}) {
  const p = {
    id: siguienteId++, privada,
    url: resolverUrl(url || cfg.paginaInicio, privada),
    titulo: titulo || "Nueva pestaña", favicon: favicon || null,
    cargando: false, dormida: false, audible: false, silenciada: false, bloqueados: 0, zoom: 100,
    puedeAtras: false, puedeAdelante: false, error: null, ultimoUso: Date.now(),
    historial: historial || null, indice, vista: null, adjunta: false, wcId: null, fijada: !!fijada && !privada,
  };
  // Las fijadas van siempre al principio; las demás, nunca delante de ellas
  const nFijadas = pestanas.filter((x) => x.fijada).length;
  let pos = posicion ?? pestanas.length;
  pos = p.fijada ? Math.min(pos, nFijadas) : Math.max(pos, nFijadas);
  pestanas.splice(pos, 0, p);
  if (dormida || enEspera) p.dormida = true;
  else despertar(p);
  if (p.favicon) enviarFavicon(p);
  if (activarla) activar(p.id);
  else cambio();
  return p;
}

function crearVista(p) {
  const vista = new WebContentsView({
    webPreferences: {
      session: p.privada ? sesPrivada : session.defaultSession,
      // Seguridad: la página no tiene acceso a nada del navegador
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
      webviewTag: false,
      safeDialogs: true,
      spellcheck: true,
      plugins: true, // visor de PDF integrado
      // Vídeos que se reproducen solos: solo cuando ya has tocado la página (como mucho, en silencio)
      autoplayPolicy: (ajustes().bloquearAutoplay ?? true) ? "document-user-activation-required" : "no-user-gesture-required",
    },
  });
  vista.setBackgroundColor(cfg.colores.pagina);
  p.vista = vista;
  p.wcId = vista.webContents.id;
  vista.webContents.setWebRTCIPHandlingPolicy(vpn.politicaWebRTC());
  eventos(p);
}

function despertar(p) {
  crearVista(p);
  p.dormida = false;
  const wc = p.vista.webContents;
  if (p.historial?.length) {
    // Recupera el historial de la pestaña (atrás/adelante) y su posición de scroll
    wc.navigationHistory.restore({ entries: p.historial, index: p.indice }).catch(() => {});
  } else {
    wc.loadURL(p.url).catch(() => {});
  }
  p.historial = null;
}

function destruirVista(p) {
  if (!p.vista) return;
  if (p.adjunta) win.contentView.removeChildView(p.vista);
  p.adjunta = false;
  if (!p.vista.webContents.isDestroyed()) p.vista.webContents.close();
  p.vista = null;
}

// Historial de la pestaña (recortado para no guardar de más)
function historialDe(p, paraGuardar = false) {
  let entradas = p.historial;
  let indice = p.indice;
  if (p.vista && !p.vista.webContents.isDestroyed()) {
    const h = p.vista.webContents.navigationHistory;
    entradas = h.getAllEntries();
    indice = h.getActiveIndex();
  }
  if (!entradas?.length) return { entradas: null, indice: undefined };
  if (paraGuardar) {
    // Las páginas de lectura (data:) no se guardan: son enormes y se regeneran con un clic
    const sinDatos = (e) => !e.url.startsWith("data:");
    const antes = entradas.slice(0, indice + 1).filter(sinDatos).length;
    entradas = entradas.filter(sinDatos);
    if (!entradas.length) return { entradas: null, indice: undefined };
    indice = Math.max(0, antes - 1);
  }
  const inicio = Math.max(0, indice - 15);
  const fin = Math.min(entradas.length, indice + 5);
  entradas = entradas.slice(inicio, fin).map((e, i) =>
    paraGuardar && i !== indice - inicio ? { url: e.url, title: e.title } : e);
  return { entradas, indice: indice - inicio };
}

function dormir(p) {
  const h = historialDe(p);
  p.historial = h.entradas;
  p.indice = h.indice;
  permisos.cancelarDePestana(p.id);
  destruirVista(p);
  p.dormida = true;
  p.audible = false;
  p.cargando = false;
  p.conSonido = p.reproduciendo = p.pipAuto = false;
  cambio(false);
}

// Pestañas que se pueden dormir sin que lo notes
const dormible = (p) => p.vista && p.id !== activaId && !visibles().includes(p) && !p.privada && !p.audible && !p.cargando;

function revisarDormidas() {
  const minutos = ajustes().dormirMin ?? cfg.dormirPestanasMinutos;
  if (minutos) {
    const limite = Date.now() - minutos * 60 * 1000;
    for (const p of pestanas) if (dormible(p) && p.ultimoUso < limite) dormir(p);
  }
  // Poca memoria libre en el PC (<10 %): dormir las 2 pestañas que llevan más tiempo sin usarse
  if (os.freemem() / os.totalmem() < 0.1) {
    pestanas.filter(dormible).sort((a, b) => a.ultimoUso - b.ultimoUso).slice(0, 2).forEach(dormir);
  }
}

// Duerme todas las de fondo (botón de Ajustes y al estar minimizada); devuelve cuántas
function dormirFondo() {
  const lista = pestanas.filter(dormible);
  lista.forEach(dormir);
  return lista.length;
}

// Memoria que usa el navegador entero (todos sus procesos)
function rendimiento() {
  const kb = app.getAppMetrics().reduce((s, m) => s + (m.memory?.workingSetSize || 0), 0);
  return {
    memoriaMB: Math.round(kb / 1024),
    despiertas: pestanas.filter((p) => p.vista).length,
    dormidas: pestanas.filter((p) => !p.vista).length,
  };
}

// =====================================================
//  EVENTOS DE CADA PÁGINA
// =====================================================
function eventos(p) {
  const wc = p.vista.webContents;
  const nav = () => {
    if (wc.isDestroyed()) return;
    p.puedeAtras = wc.navigationHistory.canGoBack();
    p.puedeAdelante = wc.navigationHistory.canGoForward();
    p.zoom = Math.round(wc.getZoomFactor() * 100);
  };

  wc.on("did-start-loading", () => { p.cargando = true; cambio(false); });
  const quitarFavicon = () => {
    if (!p.favicon) return;
    p.favicon = null;
    enviarFavicon(p);
  };
  wc.on("did-stop-loading", () => {
    p.cargando = false;
    // La página nueva no trajo icono: no dejar el de la anterior
    if (p.esperandoFavicon) { p.esperandoFavicon = false; quitarFavicon(); }
    nav();
    cambio();
  });
  wc.on("did-start-navigation", (d) => {
    if (d.isMainFrame && !d.isSameDocument && !d.url.startsWith("data:text/html")) {
      p.legible = false;
      p.idioma = "";
      p.bloqueados = 0;
      p.error = null;
      p.esperandoFavicon = true;
      permisos.cancelarDePestana(p.id);
    }
  });
  wc.on("did-navigate", (_e, url) => {
    if (!url.startsWith("data:")) p.lector = null; // salió del modo lectura
    if (!(p.error && url.startsWith("data:"))) p.url = url;
    nav();
    cambio();
  });
  wc.on("did-navigate-in-page", (_e, url, principal) => {
    if (principal) { p.url = url; nav(); cambio(); }
  });
  wc.on("did-finish-load", () => {
    analizarPagina(p);
    if (avisoPrimera) { avisoPrimera(); avisoPrimera = null; }
  });
  // Pantalla dividida: al hacer clic en una de las dos mitades, esa pasa a ser la activa
  wc.on("focus", () => {
    if (p.id === activaId || !visibles().includes(p)) return;
    activaId = p.id;
    p.ultimoUso = Date.now();
    enviarUI("buscar-resultado", null);
    cambio(false);
  });
  wc.on("page-title-updated", (_e, titulo) => { p.titulo = titulo; cambio(); });
  wc.on("page-favicon-updated", (_e, lista) => { p.esperandoFavicon = false; procesarFavicon(p, lista[0]); });
  wc.on("did-fail-load", (_e, codigo, desc, url, principal) => {
    if (!principal || codigo === -3) return; // -3 = cancelada (normal)
    p.esperandoFavicon = false;
    quitarFavicon();
    p.error = { codigo, desc, url };
    p.url = url;
    mostrarError(p);
    cambio();
  });
  wc.on("render-process-gone", (_e, d) => {
    if (d.reason === "clean-exit" || wc.isDestroyed()) return;
    p.error = { codigo: "crash", desc: d.reason, url: p.url };
    p.cargando = false;
    mostrarError(p, true);
    cambio();
  });
  wc.on("audio-state-changed", (e) => { p.audible = e.audible; cambio(false); });
  medios.vigilar(p, wc);
  wc.on("zoom-changed", (_e, dir) => zoom(p, dir === "in" ? 1 : -1)); // Ctrl + rueda
  wc.on("enter-html-full-screen", () => setPantallaCompleta(true));
  wc.on("leave-html-full-screen", () => setPantallaCompleta(false));
  wc.on("found-in-page", (_e, r) => {
    if (p.id === activaId) enviarUI("buscar-resultado", { actual: r.activeMatchOrdinal, total: r.matches });
  });
  wc.on("context-menu", (_e, params) => menuContextual(p, params));
  wc.on("before-input-event", (e, input) => { if (atajo(input)) e.preventDefault(); });

  wc.setWindowOpenHandler(({ url, disposition, features }) => {
    // Ventanas emergentes de inicio de sesión (Google, PayPal…): ventana real, para que funcionen
    if (disposition === "new-window" && features) {
      return {
        action: "allow",
        overrideBrowserWindowOptions: {
          width: 560, height: 720, autoHideMenuBar: true, backgroundColor: "#ffffff",
          webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false },
        },
      };
    }
    nueva({ url, privada: p.privada, activar: disposition !== "background-tab", posicion: pestanas.indexOf(p) + 1 });
    return { action: "deny" };
  });
}

function mostrarError(p, recargar = false) {
  const wc = p.vista?.webContents;
  if (!wc || wc.isDestroyed()) return;
  const html = paginaError(p.error, cfg.colores, vpn.funcionando());
  const cargarDatos = () => wc.loadURL("data:text/html;charset=utf-8," + encodeURIComponent(html)).catch(() => {});
  if (recargar) return cargarDatos();
  // Se escribe sobre la página de error en blanco (así la dirección no cambia)
  wc.executeJavaScript(`document.open();document.write(${JSON.stringify(html)});document.close();`).catch(cargarDatos);
}

async function procesarFavicon(p, url) {
  if (!url) return;
  try {
    let favicon = url;
    if (!url.startsWith("data:")) {
      const ses = p.privada ? sesPrivada : session.defaultSession;
      const r = await ses.fetch(url);
      if (!r.ok) return;
      const buf = Buffer.from(await r.arrayBuffer());
      if (!buf.length || buf.length > 300000) return;
      const tipo = (r.headers.get("content-type") || "image/x-icon").split(";")[0];
      favicon = `data:${tipo};base64,${buf.toString("base64")}`;
    }
    if (favicon !== p.favicon) {
      p.favicon = favicon;
      enviarFavicon(p);
      cambio();
    }
  } catch { /* sin icono */ }
}

// =====================================================
//  ACCIONES
// =====================================================
function activar(id) {
  const p = porId(id);
  if (!p) return;
  const anterior = actual();
  if (anterior && anterior !== p) {
    anterior.vista?.webContents.stopFindInPage("clearSelection");
    anterior.ultimoUso = Date.now();
  }
  activaId = id;
  p.ultimoUso = Date.now();
  capturas.cerrarEditor();
  mostrarVisibles();
  medios.alCambiarPestana(anterior, p);
  enviarUI("buscar-resultado", null);
  if (esNueva(p.url)) enviarUI("enfocar-direccion");
  else if (!win.webContents.isFocused() || anterior !== p) p.vista?.webContents.focus();
  cambio();
}

function cerrar(id) {
  const i = pestanas.findIndex((p) => p.id === id);
  if (i === -1) return;
  const p = pestanas[i];
  if (!p.privada && !esNueva(p.url)) {
    const h = historialDe(p);
    cerradas.push({ url: p.url, titulo: p.titulo, favicon: p.favicon, historial: h.entradas, indice: h.indice, posicion: i });
    if (cerradas.length > 25) cerradas.shift();
  }
  permisos.cancelarDePestana(p.id);
  const estabaEnPar = par && (par.a === id || par.b === id);
  if (estabaEnPar) par = null;
  destruirVista(p);
  pestanas.splice(i, 1);

  // Al cerrar la última pestaña privada se borra todo rastro
  if (p.privada && !pestanas.some((x) => x.privada)) {
    sesPrivada.clearStorageData().catch(() => {});
    sesPrivada.clearCache().catch(() => {});
  }
  if (!pestanas.length) return nueva();
  if (activaId === id) {
    activaId = null;
    activar(pestanas[Math.min(i, pestanas.length - 1)].id);
  } else {
    if (estabaEnPar) mostrarVisibles();
    cambio();
  }
}

function reabrir() {
  const c = cerradas.pop();
  if (c) nueva({ url: c.url, titulo: c.titulo, favicon: c.favicon, historial: c.historial, indice: c.indice, posicion: Math.min(c.posicion, pestanas.length) });
}

function mover(id, indice) {
  const i = pestanas.findIndex((p) => p.id === id);
  if (i === -1) return;
  const [p] = pestanas.splice(i, 1);
  const nFijadas = pestanas.filter((x) => x.fijada).length;
  const destino = p.fijada ? Math.min(indice, nFijadas) : Math.max(indice, nFijadas);
  pestanas.splice(Math.max(0, Math.min(destino, pestanas.length)), 0, p);
  cambio();
}

function ciclar(dir) {
  const i = pestanas.findIndex((p) => p.id === activaId);
  activar(pestanas[(i + dir + pestanas.length) % pestanas.length].id);
}

function aUrl(texto) {
  texto = texto.trim();
  if (/^[a-z]+:\/\//i.test(texto) || /^(about|data|mailto):/i.test(texto)) return texto;
  if (/^localhost(:\d+)?(\/|$)/.test(texto)) return "http://" + texto;
  if (/^\d{1,3}(\.\d{1,3}){3}(:\d+)?(\/|$)/.test(texto)) return "http://" + texto;
  if (!texto.includes(" ") && /^[^\s]+\.[a-z]{2,}(:\d+)?(\/.*)?$/i.test(texto)) return "https://" + texto;
  return cfg.buscador.replace("%s", encodeURIComponent(texto));
}

function cargar(p, url) {
  if (enEspera) { p.url = url; p.historial = null; p.titulo = url; cambio(); return; } // se cargará al terminar el arranque
  if (!p.vista) despertar(p);
  p.vista.webContents.loadURL(url).catch(() => {});
  p.vista.webContents.focus();
}

const wcActiva = () => {
  const p = actual();
  if (p && !p.vista) despertar(p);
  return p?.vista?.webContents;
};

function navegar(texto) {
  if (texto.trim()) cargar(actual(), aUrl(texto));
}
const abrirEnActual = (url) => cargar(actual(), url);
const atras = () => wcActiva()?.navigationHistory.goBack();
const adelante = () => wcActiva()?.navigationHistory.goForward();
const detener = () => wcActiva()?.stop();
const inicio = () => cargar(actual(), resolverUrl(cfg.paginaInicio, actual().privada));
const imprimir = () => wcActiva()?.print({}, () => {});
const herramientas = () => wcActiva()?.toggleDevTools();

function recargar(forzar = false) {
  const p = actual();
  const wc = wcActiva();
  if (!wc) return;
  // Con error se vuelve a intentar la dirección original (no la página de error)
  if (p.error) return wc.loadURL(p.error.url).catch(() => {});
  forzar ? wc.reloadIgnoringCache() : wc.reload();
}

function zoom(p, paso) {
  const wc = p?.vista?.webContents;
  if (!wc) return;
  const f = wc.getZoomFactor();
  let nuevo = 1;
  if (paso > 0) nuevo = NIVELES_ZOOM.find((n) => n > f + 0.001) ?? f;
  if (paso < 0) nuevo = [...NIVELES_ZOOM].reverse().find((n) => n < f - 0.001) ?? f;
  wc.setZoomFactor(nuevo);
  p.zoom = Math.round(nuevo * 100);
  cambio(false);
}

function buscar({ texto, adelante: haciaAdelante = true, nueva: nuevaBusqueda = true }) {
  const wc = wcActiva();
  if (!wc) return;
  if (!texto) {
    wc.stopFindInPage("clearSelection");
    enviarUI("buscar-resultado", null);
    return;
  }
  wc.findInPage(texto, { forward: haciaAdelante, findNext: nuevaBusqueda });
}

function silenciar(id) {
  const p = porId(id);
  const wc = p?.vista?.webContents;
  if (!wc) return;
  wc.setAudioMuted(!wc.isAudioMuted());
  p.silenciada = wc.isAudioMuted();
  cambio(false);
}

function alternarMarcador() {
  const p = actual();
  if (!p || esNueva(p.url) || p.error) return;
  marcadores.alternar(p.url, p.titulo);
  cambio(false);
}

function setArea(a) {
  area = { x: Math.round(a.x), y: Math.round(a.y), width: Math.max(1, Math.round(a.width)), height: Math.max(1, Math.round(a.height)) };
  ajustarVista();
}

// Pestañas que se ven ahora: la activa, o las dos de la pantalla dividida
function visibles() {
  const p = actual();
  if (!p) return [];
  if (par && (par.a === activaId || par.b === activaId)) {
    const a = porId(par.a), b = porId(par.b);
    if (a && b) return [a, b];
  }
  return [p];
}

// Coloca en la ventana las vistas que tocan y quita las demás
function mostrarVisibles() {
  if (enEspera) return cambio(false);
  const ver = visibles();
  for (const x of ver) if (!x.vista) despertar(x);
  for (const x of pestanas) {
    if (x.vista && x.adjunta && !ver.includes(x)) {
      win.contentView.removeChildView(x.vista);
      x.adjunta = false;
    }
  }
  for (const x of ver) {
    if (!x.adjunta) { win.contentView.addChildView(x.vista); x.adjunta = true; }
  }
  ajustarVista();
}

const HUECO = 8; // separación entre las dos mitades
const MARCO = 2; // borde de color alrededor de la mitad activa
function ajustarVista() {
  const p = actual();
  if (!p?.vista) return;
  const ver = visibles();
  if (pantallaCompleta) {
    const [width, height] = win.getContentSize();
    for (const x of ver) x.vista?.setBounds(x === p ? { x: 0, y: 0, width, height } : { x: 0, y: 0, width: 0, height: 0 });
  } else if (ver.length === 2) {
    const izq = Math.floor((area.width - HUECO) / 2);
    const mitades = [
      { x: area.x, width: izq },
      { x: area.x + izq + HUECO, width: area.width - izq - HUECO },
    ];
    ver.forEach((x, i) => x.vista?.setBounds({
      x: mitades[i].x + MARCO, y: area.y + MARCO,
      width: Math.max(1, mitades[i].width - 2 * MARCO), height: Math.max(1, area.height - 2 * MARCO),
    }));
  } else {
    p.vista.setBounds(area);
  }
}

// Activa o quita la pantalla dividida. Con "id": esa pestaña se pone al lado de la actual.
function dividir(id) {
  const p = actual();
  if (!p) return;
  if (par && visibles().length === 2 && (id == null || id === par.a || id === par.b)) {
    par = null; // quitar
  } else {
    let otra = id != null && id !== p.id ? porId(id) : null;
    // Sin elegir: la última que usaste; si no hay otra, una pestaña nueva
    if (!otra) otra = pestanas.filter((x) => x !== p).sort((a, b) => b.ultimoUso - a.ultimoUso)[0];
    if (!otra) otra = nueva({ activar: false, privada: p.privada });
    // Se colocan juntas en la barra
    pestanas.splice(pestanas.indexOf(otra), 1);
    pestanas.splice(pestanas.indexOf(p) + 1, 0, otra);
    par = { a: p.id, b: otra.id };
  }
  mostrarVisibles();
  cambio(false);
}

// =====================================================
//  FIJAR, IMAGEN EN IMAGEN, CAPTURA
// =====================================================
function fijar(id) {
  const p = porId(id);
  if (!p || p.privada) return;
  const i = pestanas.indexOf(p);
  pestanas.splice(i, 1);
  p.fijada = !p.fijada;
  // Al fijar: al final del grupo de fijadas; al desfijar: justo detrás de ellas
  pestanas.splice(pestanas.filter((x) => x.fijada).length, 0, p);
  cambio();
}

// Vídeo en una ventanita flotante que se queda encima de todo
function imagenEnImagen(p = actual(), x, y) {
  const wc = p?.vista?.webContents;
  if (!wc) return;
  const punto = x != null ? `document.elementFromPoint(${Number(x)}, ${Number(y)})?.closest?.("video")` : "null";
  wc.executeJavaScript(`(async () => {
    if (document.pictureInPictureElement) { await document.exitPictureInPicture(); return "fuera"; }
    const videos = [...document.querySelectorAll("video")];
    const v = ${punto} || videos.find((v) => !v.paused && v.readyState > 1) ||
      videos.sort((a, b) => b.clientWidth * b.clientHeight - a.clientWidth * a.clientHeight)[0];
    if (!v) return "sin-video";
    v.disablePictureInPicture = false;
    await v.requestPictureInPicture();
    return "ok";
  })()`, true).then((r) => {
    if (r === "sin-video") enviarUI("aviso", "No hay ningún vídeo en esta página (o está dentro de otro marco).");
  }).catch(() => enviarUI("aviso", "Esta web no permite sacar el vídeo en imagen en imagen."));
}

// Capturas (capturas.js): lo que se ve, la página completa o recortar y marcar
function capturar(p = actual(), modo = "visible") {
  const wc = p?.vista?.webContents;
  if (!wc) return Promise.resolve();
  if (modo === "completa") return capturas.completa(wc);
  if (modo === "recortar") return capturas.recortar(p.vista);
  return capturas.visible(wc);
}
const abrirCaptura = (que) => capturas.abrir(que);

// Mini reproductor de la barra
function accionMedio(id, que) {
  const p = porId(id);
  if (!p) return;
  if (que === "ir") return activar(p.id);
  medios.accion(p, que);
}
const menuVolumen = ({ id, x, y }) => medios.menuVolumen(porId(id), x, y);

// =====================================================
//  MODO LECTURA Y TRADUCTOR
// =====================================================
const traducible = (p) => !!p.idioma && !/^es\b/i.test(p.idioma) && /^https?:/.test(p.url) && !/\.translate\.goog$/.test(hostDe(p.url));
const hostDe = (u) => { try { return new URL(u).hostname; } catch { return ""; } };

// Tras cargar cada web: ¿tiene un artículo para leer? ¿en qué idioma está?
function analizarPagina(p) {
  const wc = p.vista?.webContents;
  if (!wc || wc.isDestroyed() || !/^https?:/.test(wc.getURL())) return;
  JS_LEGIBLE ??= leerModulo("Readability-readerable.js");
  wc.executeJavaScriptInIsolatedWorld(MUNDO_AISLADO, [{
    code: JS_LEGIBLE + ";({ legible: isProbablyReaderable(document), idioma: document.documentElement.lang || '' })",
  }]).then((r) => {
    if (!r) return;
    p.legible = !!r.legible;
    p.idioma = String(r.idioma || "").slice(0, 12);
    cambio(false);
  }).catch(() => {});
}

async function lectura() {
  const p = actual();
  const wc = p?.vista?.webContents;
  if (!wc) return;
  // Si ya está en modo lectura: volver a la web
  if (p.lector) {
    if (wc.navigationHistory.canGoBack()) wc.navigationHistory.goBack();
    else wc.loadURL(p.lector.url).catch(() => {});
    return;
  }
  if (!/^https?:/.test(wc.getURL())) return;
  JS_LECTOR ??= leerModulo("Readability.js");
  const r = await wc.executeJavaScriptInIsolatedWorld(MUNDO_AISLADO, [{
    code: JS_LECTOR + `;(() => {
      const a = new Readability(document.cloneNode(true), { charThreshold: 300 }).parse();
      return a && { titulo: a.title, contenido: a.content, autor: a.byline, sitio: a.siteName,
        idioma: document.documentElement.lang || "", caracteres: a.length || 0 };
    })()`,
  }]).catch(() => null);
  if (!r?.contenido) { enviarUI("aviso", "Esta página no tiene un artículo que se pueda leer en modo lectura."); return; }
  const html = paginaLectura(r, p.url, cfg.temaEfectivo, cfg.colores);
  const url = "data:text/html;charset=utf-8;base64," + Buffer.from(html).toString("base64");
  if (url.length > 2 * 1024 * 1024) { enviarUI("aviso", "El artículo es demasiado largo para el modo lectura."); return; }
  p.lector = { url: p.url };
  wc.loadURL(url).catch(() => {});
}

// Traduce la página al español con Google Traductor (Google ve la dirección de la página)
function traducir(url) {
  const p = actual();
  const destino = url || p?.lector?.url || p?.url;
  if (!p || !/^https?:/.test(destino || "")) return;
  cargar(p, `https://translate.google.com/translate?sl=auto&tl=es&hl=es&u=${encodeURIComponent(destino)}`);
}
const traducirTexto = (texto, privada) =>
  nueva({ url: `https://translate.google.com/?sl=auto&tl=es&op=translate&text=${encodeURIComponent(texto.slice(0, 4000))}`, privada });

function setPantallaCompleta(valor) {
  pantallaCompleta = valor;
  win.setFullScreen(valor);
  ajustarVista();
  cambio(false);
}

// La VPN cambió: aplicar su política de WebRTC a todas las páginas
function actualizarWebRTC() {
  for (const p of pestanas) p.vista?.webContents.setWebRTCIPHandlingPolicy(vpn.politicaWebRTC());
}

// Contador del escudo (el bloqueador identifica la página por su webContents)
function bloqueado(wcId) {
  const p = pestanas.find((x) => x.wcId === wcId);
  if (p) { p.bloqueados++; cambio(false); }
}

const porWebContents = (wc) => pestanas.find((p) => p.vista?.webContents === wc) || null;

// =====================================================
//  ATAJOS DE TECLADO (desde la página o desde la interfaz)
// =====================================================
function atajo(input) {
  if (input.type !== "keyDown") return false;
  const ctrl = input.control || input.meta;
  const shift = input.shift;
  const k = input.key.toLowerCase();
  const code = input.code;
  const hecho = (fn) => { fn(); return true; };

  if (ctrl && shift && k === "n") return hecho(() => nueva({ privada: true }));
  if (ctrl && shift && k === "t") return hecho(reabrir);
  if (ctrl && shift && k === "i") return hecho(herramientas);
  if (ctrl && shift && k === "r") return hecho(() => recargar(true));
  if (ctrl && k === "t") return hecho(() => nueva());
  if (ctrl && k === "w") return hecho(() => cerrar(activaId));
  if (ctrl && k === "tab") return hecho(() => ciclar(shift ? -1 : 1));
  if (ctrl && /^[1-9]$/.test(input.key)) {
    return hecho(() => {
      const p = input.key === "9" ? pestanas.at(-1) : pestanas[+input.key - 1];
      if (p) activar(p.id);
    });
  }
  if (ctrl && (k === "+" || k === "=" || code === "NumpadAdd")) return hecho(() => zoom(actual(), 1));
  if (ctrl && (k === "-" || code === "NumpadSubtract")) return hecho(() => zoom(actual(), -1));
  if (ctrl && (k === "0" || code === "Numpad0")) return hecho(() => zoom(actual(), 0));
  if (ctrl && k === "l") return hecho(() => { win.webContents.focus(); enviarUI("enfocar-direccion"); });
  if (ctrl && k === "f") return hecho(() => { win.webContents.focus(); enviarUI("abrir-buscar"); });
  if (ctrl && k === "d") return hecho(alternarMarcador);
  if (ctrl && k === "j") return hecho(() => enviarUI("abrir-panel", "descargas"));
  if (ctrl && k === "p") return hecho(imprimir);
  if (ctrl && shift && k === "s") return hecho(() => dividir());
  if (ctrl && shift && k === "x") return hecho(() => capturar(actual(), "recortar").catch(() => {}));
  if (input.key === "F9") return hecho(lectura);
  if (ctrl && input.key === "F5") return hecho(() => recargar(true));
  if ((ctrl && k === "r") || input.key === "F5") return hecho(() => recargar(false));
  if (input.alt && input.key === "ArrowLeft") return hecho(atras);
  if (input.alt && input.key === "ArrowRight") return hecho(adelante);
  if (input.key === "F11") return hecho(() => win.setFullScreen(!win.isFullScreen()));
  if (input.key === "F12") return hecho(herramientas);
  return false;
}

// =====================================================
//  MENÚ DEL BOTÓN DERECHO
// =====================================================
function menuContextual(p, m) {
  const wc = p.vista.webContents;
  const sep = { type: "separator" };
  const buscarTexto = (t) => cfg.buscador.replace("%s", encodeURIComponent(t));
  const despues = () => pestanas.indexOf(p) + 1;
  const items = [];

  if (m.linkURL) {
    items.push(
      { label: "Abrir enlace en pestaña nueva", click: () => nueva({ url: m.linkURL, privada: p.privada, activar: false, posicion: despues() }) },
      { label: "Abrir enlace en pestaña privada", click: () => nueva({ url: m.linkURL, privada: true }) },
      { label: "Copiar dirección del enlace", click: () => clipboard.writeText(m.linkURL) },
      sep,
    );
  }
  if (m.mediaType === "image" && m.srcURL) {
    items.push(
      { label: "Abrir imagen en pestaña nueva", click: () => nueva({ url: m.srcURL, privada: p.privada, posicion: despues() }) },
      { label: "Copiar imagen", click: () => wc.copyImageAt(m.x, m.y) },
      { label: "Guardar imagen", click: () => wc.downloadURL(m.srcURL) },
      sep,
    );
  }
  if (m.mediaType === "video") {
    items.push(
      { label: "Imagen en imagen", click: () => imagenEnImagen(p, m.x, m.y) },
      sep,
    );
  }
  if (m.isEditable) {
    const f = m.editFlags;
    items.push(
      { label: "Deshacer", enabled: f.canUndo, click: () => wc.undo() },
      { label: "Rehacer", enabled: f.canRedo, click: () => wc.redo() },
      sep,
      { label: "Cortar", enabled: f.canCut, click: () => wc.cut() },
      { label: "Copiar", enabled: f.canCopy, click: () => wc.copy() },
      { label: "Pegar", enabled: f.canPaste, click: () => wc.paste() },
      { label: "Seleccionar todo", click: () => wc.selectAll() },
      sep,
    );
    // Sugerencias del corrector ortográfico
    if (m.misspelledWord && m.dictionarySuggestions.length) {
      items.unshift(...m.dictionarySuggestions.slice(0, 4).map((s) => ({ label: s, click: () => wc.replaceMisspelling(s) })), sep);
    }
  } else if (m.selectionText.trim()) {
    const t = m.selectionText.trim();
    items.push(
      { label: "Copiar", click: () => wc.copy() },
      { label: `Buscar «${t.length > 28 ? t.slice(0, 28) + "…" : t}»`, click: () => nueva({ url: buscarTexto(t), privada: p.privada, posicion: despues() }) },
      { label: "Traducir al español", click: () => traducirTexto(t, p.privada) },
      sep,
    );
  }
  if (!m.linkURL && !m.isEditable && !m.selectionText.trim() && m.mediaType === "none") {
    const h = wc.navigationHistory;
    items.push(
      { label: "Atrás", enabled: h.canGoBack(), click: () => h.goBack() },
      { label: "Adelante", enabled: h.canGoForward(), click: () => h.goForward() },
      { label: "Recargar", click: () => wc.reload() },
      sep,
      { label: "Imprimir…", click: imprimir },
      { label: "Captura de pantalla", submenu: menuCaptura(p) },
      { label: "Buscar en la página", click: () => { win.webContents.focus(); enviarUI("abrir-buscar"); } },
      { label: p.lector ? "Salir del modo lectura" : "Modo lectura", enabled: !!(p.legible || p.lector), click: lectura },
      { label: "Traducir página al español", enabled: /^https?:/.test(p.lector?.url || p.url), click: () => traducir() },
      sep,
    );
  }
  items.push({ label: "Inspeccionar", click: () => wc.inspectElement(m.x, m.y) });
  Menu.buildFromTemplate(items).popup({ window: win });
}

// Submenú de capturas (menú ⋯ y botón derecho)
function menuCaptura(p = actual()) {
  const c = (modo) => () => capturar(p, modo).catch(() => {});
  return [
    { label: "Lo que se ve", click: c("visible") },
    { label: "Página completa", click: c("completa") },
    { label: "Recortar y marcar…", accelerator: "Ctrl+Shift+X", registerAccelerator: false, click: c("recortar") },
  ];
}

function menuPestana(id) {
  const p = porId(id);
  if (!p) return;
  const i = pestanas.indexOf(p);
  Menu.buildFromTemplate([
    { label: "Recargar", click: () => { if (p.vista) p.vista.webContents.reload(); else activar(p.id); } },
    { label: p.fijada ? "Desfijar" : "Fijar", enabled: !p.privada, click: () => fijar(p.id) },
    { label: "Duplicar", click: () => { const h = historialDe(p); nueva({ url: p.url, privada: p.privada, historial: h.entradas, indice: h.indice, posicion: i + 1 }); } },
    { label: p.silenciada ? "Activar sonido" : "Silenciar", enabled: !!p.vista, click: () => silenciar(p.id) },
    { label: `Volumen (${Math.round((p.volumen ?? 1) * 100)} %)`, submenu: medios.itemsVolumen(p) },
    { label: "Dormir pestaña", enabled: !!p.vista && p.id !== activaId && !visibles().includes(p), click: () => dormir(p) },
    par && visibles().includes(p) && visibles().length === 2
      ? { label: "Quitar pantalla dividida", click: () => dividir() }
      : { label: "Ver al lado de la pestaña actual", enabled: p.id !== activaId, click: () => dividir(p.id) },
    { type: "separator" },
    { label: "Cerrar", click: () => cerrar(p.id) },
    { label: "Cerrar las demás", enabled: pestanas.length > 1, click: () => { for (const x of [...pestanas]) if (x !== p) cerrar(x.id); } },
    { label: "Cerrar las de abajo", enabled: i < pestanas.length - 1, click: () => { for (const x of pestanas.slice(i + 1)) cerrar(x.id); } },
  ]).popup({ window: win });
}

// Tras cambiar de VPN: recargar las páginas abiertas para que usen la nueva ruta
function recargarTodas() {
  for (const p of pestanas) if (p.vista && !esNueva(p.url)) p.vista.webContents.reload();
}
// Cambió el tema: fondo de las vistas y páginas de "nueva pestaña" con los colores nuevos
function refrescarTema() {
  for (const p of pestanas) {
    if (!p.vista) continue;
    p.vista.setBackgroundColor(cfg.colores.pagina);
    if (esNueva(p.url)) p.vista.webContents.loadURL(resolverUrl("nueva", p.privada));
  }
}
const recargarActiva = () => { const p = actual(); if (p?.vista && !esNueva(p.url)) p.vista.webContents.reload(); };

function menuFavorito(url) {
  Menu.buildFromTemplate([
    { label: "Abrir", click: () => abrirEnActual(url) },
    { label: "Abrir en pestaña nueva", click: () => nueva({ url }) },
    { label: "Abrir en pestaña privada", click: () => nueva({ url, privada: true }) },
    { type: "separator" },
    { label: "Quitar de favoritos", click: () => { marcadores.quitar(url); cambio(false); } },
  ]).popup({ window: win });
}

// =====================================================
//  SESIÓN (pestañas de la última vez)
// =====================================================
function datosSesion() {
  const normales = pestanas.filter((p) => !p.privada);
  return {
    activa: normales.findIndex((p) => p.id === activaId),
    pestanas: normales.map((p) => {
      const h = historialDe(p, true);
      return {
        url: p.error?.url || p.lector?.url || p.url, titulo: p.titulo,
        favicon: p.favicon && p.favicon.length < 40000 ? p.favicon : null,
        historial: h.entradas, indice: h.indice, fijada: !!p.fijada,
      };
    }),
  };
}
const guardarSesionYa = () => datos.guardarJSONYa("sesion.json", datosSesion());

// Reabre las pestañas de la última vez: solo carga la activa; las demás, dormidas
function restaurar() {
  const s = datos.leerJSON("sesion.json", null);
  if (!(ajustes().restaurar ?? cfg.restaurarPestanas) || !s?.pestanas?.length) return false;
  for (const t of s.pestanas) {
    // Las "nueva pestaña" se crean de cero (llevan los colores del tema en la dirección)
    if (esNueva(t.url)) { nueva({ url: "nueva", dormida: true, activar: false }); continue; }
    nueva({ url: t.url, titulo: t.titulo, favicon: t.favicon, historial: t.historial, indice: t.indice, dormida: true, activar: false, fijada: t.fijada });
  }
  const elegida = pestanas[s.activa] || pestanas[0];
  activar(elegida.id);
  return true;
}

module.exports = {
  iniciar, nueva, cerrar, activar, mover, reabrir, navegar, abrirEnActual,
  atras, adelante, recargar, detener, inicio, imprimir, buscar, silenciar,
  zoomActual: (paso) => zoom(actual(), paso), alternarMarcador, menuFavorito, menuPestana,
  recargarTodas, recargarActiva, refrescarTema, dormirFondo, rendimiento,
  alCargarPrimera: (fn) => { avisoPrimera = fn; },
  esperar: (valor) => { enEspera = valor; if (!valor) mostrarVisibles(); else cambio(false); },
  dividir, lectura, traducir, fijar, imagenEnImagen, capturar, abrirCaptura, menuCaptura,
  accionMedio, menuVolumen,
  setArea, atajo, estado, favicons, restaurar, guardarSesionYa,
  actualizarWebRTC, bloqueado, porWebContents, esNueva,
};
