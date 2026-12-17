// Interfaz "Minimal": una sola barra (navegación, dirección y pestañas) y la página debajo.
// Dibuja lo que le dice el proceso principal y le envía las acciones.
// (window.api lo crea preload.js y ya está disponible como "api")
const $ = (s, el = document) => el.querySelector(s);
const esc = (t) => String(t ?? "").replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

// =====================================================
//  ICONOS (SVG, estilo Lucide)
// =====================================================
const RUTAS = {
  atras: '<path d="m12 19-7-7 7-7"/><path d="M19 12H5"/>',
  adelante: '<path d="m12 5 7 7-7 7"/><path d="M5 12h14"/>',
  recargar: '<path d="M21 12a9 9 0 1 1-9-9c2.52 0 4.93 1 6.74 2.74L21 8"/><path d="M21 3v5h-5"/>',
  cerrar: '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
  mas: '<path d="M5 12h14"/><path d="M12 5v14"/>',
  menu: '<circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/><circle cx="5" cy="12" r="1"/>',
  estrella: '<path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01z"/>',
  escudoOk: '<path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z"/><path d="m9 12 2 2 4-4"/>',
  candado: '<rect width="18" height="11" x="3" y="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
  lupa: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>',
  globo: '<circle cx="12" cy="12" r="10"/><path d="M12 2a14.5 14.5 0 0 0 0 20 14.5 14.5 0 0 0 0-20"/><path d="M2 12h20"/>',
  alerta: '<circle cx="12" cy="12" r="10"/><path d="M12 8v4"/><path d="M12 16h.01"/>',
  descarga: '<path d="M12 15V3"/><path d="m7 10 5 5 5-5"/><path d="M5 21h14"/>',
  vpn: '<path d="M15.686 15A14.5 14.5 0 0 1 12 22a14.5 14.5 0 0 1 0-20 10 10 0 1 0 9.542 13"/><path d="M2 12h8.5"/><path d="M20 6V4a2 2 0 1 0-4 0v2"/><rect width="8" height="5" x="14" y="6" rx="1"/>',
  mascara: '<path d="M2 12h20"/><path d="M6 12l2-7h8l2 7"/><circle cx="7" cy="17" r="3"/><circle cx="17" cy="17" r="3"/><path d="M10 17h4"/>',
  altavoz: '<path d="M11 5 6 9H2v6h4l5 4z"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/><path d="M19 5a10 10 0 0 1 0 14"/>',
  silencio: '<path d="M11 5 6 9H2v6h4l5 4z"/><path d="m22 9-6 6"/><path d="m16 9 6 6"/>',
  carpeta: '<path d="M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z"/>',
  pausa: '<rect x="6" y="4" width="4" height="16" rx="1"/><rect x="14" y="4" width="4" height="16" rx="1"/>',
  play: '<path d="M6 3l14 9-14 9V3z"/>',
  check: '<path d="M20 6 9 17l-5-5"/>',
  arriba: '<path d="m18 15-6-6-6 6"/>',
  abajo: '<path d="m6 9 6 6 6-6"/>',
  buscarTexto: '<path d="M21 6H3"/><path d="M10 12H3"/><path d="M10 18H3"/><circle cx="17" cy="15" r="3"/><path d="m21 19-1.9-1.9"/>',
  libro: '<path d="M12 7v14"/><path d="M3 18a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h5a4 4 0 0 1 4 4 4 4 0 0 1 4-4h5a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1h-6a3 3 0 0 0-3 3 3 3 0 0 0-3-3z"/>',
  idiomas: '<path d="m5 8 6 6"/><path d="m4 14 6-6 2-3"/><path d="M2 5h12"/><path d="M7 2h1"/><path d="m22 22-5-10-5 10"/><path d="M14 18h6"/>',
  columnas: '<rect width="18" height="18" x="3" y="3" rx="2"/><path d="M12 3v18"/>',
  llave: '<path d="m15.5 7.5 2.3 2.3a1 1 0 0 0 1.4 0l2.1-2.1a1 1 0 0 0 0-1.4L19 4"/><path d="m21 2-9.6 9.6"/><circle cx="7.5" cy="15.5" r="5.5"/>',
  copiar: '<rect width="14" height="14" x="8" y="8" rx="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/>',
  papelera: '<path d="M3 6h18"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>',
  paleta: '<circle cx="13.5" cy="6.5" r=".5" fill="currentColor"/><circle cx="17.5" cy="10.5" r=".5" fill="currentColor"/><circle cx="8.5" cy="7.5" r=".5" fill="currentColor"/><circle cx="6.5" cy="12.5" r=".5" fill="currentColor"/><path d="M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c.926 0 1.648-.746 1.648-1.688 0-.437-.18-.835-.437-1.125-.29-.289-.438-.652-.438-1.125a1.64 1.64 0 0 1 1.668-1.668h1.996c3.051 0 5.555-2.503 5.555-5.554C21.965 6.012 17.461 2 12 2z"/>',
  ajustes: '<path d="M21 4h-7"/><path d="M10 4H3"/><path d="M21 12h-9"/><path d="M8 12H3"/><path d="M21 20h-5"/><path d="M12 20H3"/><path d="M14 2v4"/><path d="M8 10v4"/><path d="M16 18v4"/>',
  rayo: '<path d="M4 14a1 1 0 0 1-.78-1.63l9.9-10.2a.5.5 0 0 1 .86.46l-1.92 6.02A1 1 0 0 0 13 10h7a1 1 0 0 1 .78 1.63l-9.9 10.2a.5.5 0 0 1-.86-.46l1.92-6.02A1 1 0 0 0 11 14z"/>',
  info: '<circle cx="12" cy="12" r="10"/><path d="M12 16v-4"/><path d="M12 8h.01"/>',
  teclado: '<path d="M10 8h.01"/><path d="M12 12h.01"/><path d="M14 8h.01"/><path d="M16 12h.01"/><path d="M18 8h.01"/><path d="M6 8h.01"/><path d="M7 16h10"/><path d="M8 12h.01"/><rect width="20" height="16" x="2" y="4" rx="2"/>',
  lapiz: '<path d="M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z"/>',
  imagen: '<rect width="18" height="18" x="3" y="3" rx="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21"/>',
  anterior: '<path d="M17.97 4.29A2 2 0 0 1 21 6v12a2 2 0 0 1-3.03 1.72l-10-6a2 2 0 0 1 0-3.43z"/><path d="M3 20V4"/>',
  siguiente: '<path d="M21 4v16"/><path d="M6.03 4.29A2 2 0 0 0 3 6v12a2 2 0 0 0 3.03 1.72l10-6a2 2 0 0 0 0-3.43z"/>',
  musica: '<path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/>',
  qr: '<rect width="5" height="5" x="3" y="3" rx="1"/><rect width="5" height="5" x="16" y="3" rx="1"/><rect width="5" height="5" x="3" y="16" rx="1"/><path d="M21 16h-3a2 2 0 0 0-2 2v3"/><path d="M21 21v.01"/><path d="M12 7v3a2 2 0 0 1-2 2H7"/><path d="M3 12h.01"/><path d="M12 3h.01"/><path d="M12 16v.01"/><path d="M16 12h1"/><path d="M21 12v.01"/><path d="M12 21v-1"/>',
};
const icono = (n, t = 18) =>
  `<svg width="${t}" height="${t}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${RUTAS[n] || ""}</svg>`;
const tamanoIcono = (el) => (el.classList.contains("mini") ? 13 : el.classList.contains("peq") ? 15 : 17);
const pintarIconos = (raiz = document) =>
  raiz.querySelectorAll("[data-i]").forEach((el) => {
    if (el.dataset.pintado === el.dataset.i) return;
    const resto = [...el.childNodes].filter((n) => !(n.nodeType === 1 && n.tagName === "svg"));
    el.innerHTML = icono(el.dataset.i, tamanoIcono(el));
    resto.forEach((n) => el.appendChild(n));
    el.dataset.pintado = el.dataset.i;
  });
const ponerIcono = (el, n, t) => { if (el.dataset.actual !== n + t) { el.innerHTML = icono(n, t); el.dataset.actual = n + t; } };

// =====================================================
//  ESTADO
// =====================================================
let E = { pestanas: [], activa: null };
let CFG = { colores: {}, vpn: [] };
const favicons = new Map(); // id pestaña → data URL
let marcadores = [];
let descargas = [];
let permisosPend = [];
let vpnE = { estado: "apagada" };
let ajustes = {};
let versiones = {};
let panel = null;
let ipReal = null;

const actual = () => E.pestanas.find((p) => p.id === E.activa);
const dominio = (u) => { try { return new URL(u).hostname.replace(/^www\./, ""); } catch { return ""; } };

// =====================================================
//  TEMA
// =====================================================
function aplicarTema({ colores, tema, elegido, fondo }) {
  CFG.colores = colores;
  CFG.tema = tema;
  if (elegido) CFG.temaElegido = elegido;
  if (fondo) CFG.fondo = fondo;
  const raiz = document.documentElement;
  for (const [k, v] of Object.entries(colores)) raiz.style.setProperty("--" + k, v);
  raiz.classList.toggle("oscuro", tema === "oscuro");
  // Fondo de la barra: pintura, imagen tuya o liso
  const f = CFG.fondo || { tipo: "pintura" };
  for (const t of ["pintura", "imagen", "liso"]) raiz.classList.toggle("fondo-" + t, f.tipo === t);
  raiz.style.setProperty("--img-fondo", f.url ? `url("${f.url}")` : "none");
  if (f.tipo === "imagen" && f.url) acentoDeImagen(f.url, colores.acento);
}

// Con una imagen de fondo, el color principal sale de ella (p. ej. rojo si la imagen es roja)
function acentoDeImagen(url, porDefecto) {
  const img = new Image();
  img.onload = () => {
    try {
      const c = document.createElement("canvas");
      c.width = c.height = 32;
      const ctx = c.getContext("2d", { willReadFrequently: true });
      ctx.drawImage(img, 0, 0, 32, 32);
      const d = ctx.getImageData(0, 0, 32, 32).data;
      let r = 0, g = 0, b = 0, peso = 0;
      for (let i = 0; i < d.length; i += 4) {
        const max = Math.max(d[i], d[i + 1], d[i + 2]), min = Math.min(d[i], d[i + 1], d[i + 2]);
        const w = ((max - min) / 255) ** 2; // los colores vivos cuentan más
        r += d[i] * w; g += d[i + 1] * w; b += d[i + 2] * w; peso += w;
      }
      if (peso < 2) return;
      document.documentElement.style.setProperty("--acento", `rgb(${r / peso | 0} ${g / peso | 0} ${b / peso | 0})`);
    } catch { document.documentElement.style.setProperty("--acento", porDefecto); }
  };
  img.src = url;
}
api.on("tema", (t) => { aplicarTema(t); if (panel === "ajustes") pintarPanel(); });

// =====================================================
//  PESTAÑAS (en la barra, en horizontal)
// =====================================================
const lista = $("#lista-pestanas");
const elementos = new Map(); // id → elemento

function crearElementoPestana(p) {
  const el = document.createElement("div");
  el.className = "pestana";
  el.draggable = true;
  el.dataset.id = p.id;
  el.innerHTML = `
    <span class="icono"><img hidden alt=""><span class="globo">${icono("globo", 15)}</span><span class="anillo"></span></span>
    <span class="tit"></span>
    <button class="ib audio" hidden></button>
    <button class="ib x" title="Cerrar (Ctrl+W)">${icono("cerrar", 13)}</button>`;
  el.addEventListener("mousedown", (e) => { if (e.button === 0 && !e.target.closest("button")) api.hacer("activar", p.id); });
  el.addEventListener("auxclick", (e) => { if (e.button === 1) api.hacer("cerrar", p.id); });
  el.addEventListener("contextmenu", (e) => { e.preventDefault(); api.hacer("menu-pestana", p.id); });
  $(".x", el).addEventListener("click", () => api.hacer("cerrar", p.id));
  $(".audio", el).addEventListener("click", () => api.hacer("silenciar", p.id));
  $("img", el).addEventListener("error", (e) => { e.target.hidden = true; $(".globo", el).hidden = false; });
  // Arrastrar para reordenar
  el.addEventListener("dragstart", (e) => { e.dataTransfer.setData("text/pestana", String(p.id)); el.classList.add("arrastrando"); });
  el.addEventListener("dragend", () => el.classList.remove("arrastrando"));
  el.addEventListener("dragover", (e) => {
    if (!e.dataTransfer.types.includes("text/pestana")) return;
    e.preventDefault();
    const r = el.getBoundingClientRect();
    const despues = e.clientX > r.left + r.width / 2;
    el.classList.toggle("soltar-antes", !despues);
    el.classList.toggle("soltar-despues", despues);
  });
  el.addEventListener("dragleave", () => el.classList.remove("soltar-antes", "soltar-despues"));
  el.addEventListener("drop", (e) => {
    e.preventDefault();
    const despues = el.classList.contains("soltar-despues");
    el.classList.remove("soltar-antes", "soltar-despues");
    const id = Number(e.dataTransfer.getData("text/pestana"));
    const desde = E.pestanas.findIndex((x) => x.id === id);
    let hasta = E.pestanas.findIndex((x) => x.id === p.id) + (despues ? 1 : 0);
    if (desde < hasta) hasta--;
    if (id && desde !== hasta) api.hacer("mover", { id, indice: hasta });
  });
  return el;
}

function pintarPestanas() {
  const vivos = new Set();
  E.pestanas.forEach((p, i) => {
    vivos.add(p.id);
    let el = elementos.get(p.id);
    if (!el) { el = crearElementoPestana(p); elementos.set(p.id, el); }
    if (lista.children[i] !== el) lista.insertBefore(el, lista.children[i] || null);

    el.classList.toggle("activa", p.id === E.activa);
    el.classList.toggle("cargando", p.cargando);
    el.classList.toggle("dormida", p.dormida);
    el.classList.toggle("privada", p.privada);
    el.classList.toggle("fijada", !!p.fijada);
    // Pantalla dividida: las dos pestañas del par se ven unidas
    const enPar = !!E.par?.includes(p.id);
    el.classList.toggle("en-par", enPar);
    el.classList.toggle("visible", enPar && E.dividida && p.id !== E.activa);
    const titulo = p.nueva ? (p.privada ? "Pestaña privada" : "Nueva pestaña") : p.titulo || p.url;
    const tit = $(".tit", el);
    if (tit.textContent !== titulo) tit.textContent = titulo;
    el.title = `${titulo}${p.privada ? " · Privada" : ""}${p.dormida ? " · Dormida (ahorrando memoria)" : ""}`;

    const fav = favicons.get(p.id);
    const img = $("img", el);
    const globo = $(".globo", el);
    if (fav && img.getAttribute("src") !== fav) { img.src = fav; img.hidden = false; globo.hidden = true; }
    if (!fav && !img.hidden) { img.hidden = true; img.removeAttribute("src"); }
    if (!fav) {
      globo.hidden = false;
      ponerIcono(globo, p.privada ? "mascara" : p.nueva ? "lupa" : "globo", 15);
    }

    const audio = $(".audio", el);
    audio.hidden = !(p.audible || p.silenciada);
    if (!audio.hidden) {
      ponerIcono(audio, p.silenciada ? "silencio" : "altavoz", 13);
      audio.title = p.silenciada ? "Activar sonido" : "Silenciar";
    }
  });
  for (const [id, el] of elementos) {
    if (!vivos.has(id)) { el.remove(); elementos.delete(id); }
  }
  elementos.get(E.activa)?.scrollIntoView({ block: "nearest", inline: "nearest" });
}

// La rueda del ratón mueve las pestañas a los lados
lista.addEventListener("wheel", (e) => {
  if (lista.scrollWidth <= lista.clientWidth) return;
  e.preventDefault();
  lista.scrollLeft += e.deltaY || e.deltaX;
}, { passive: false });

// =====================================================
//  BARRA DE DIRECCIONES
// =====================================================
const dir = $("#direccion");

function urlBonita(p) {
  if (!p || p.nueva) return "";
  try {
    const u = new URL(p.url);
    if (u.protocol === "https:") return (u.host.replace(/^www\./, "") + u.pathname + u.search + u.hash).replace(/\/$/, "");
    if (u.protocol === "data:") return "";
  } catch { /* no es URL */ }
  return p.url;
}

function pintarBarra() {
  const p = actual();
  if (!p) return;
  if (document.activeElement !== dir) {
    dir.value = urlBonita(p);
  }
  const ic = $("#omni-icono");
  if (p.error) { ponerIcono(ic, "alerta", 15); ic.className = "error"; ic.title = "La página no ha podido cargarse"; }
  else if (p.nueva) { ponerIcono(ic, "lupa", 15); ic.className = ""; ic.title = ""; }
  else if (p.url.startsWith("https://")) { ponerIcono(ic, "candado", 14); ic.className = "seguro"; ic.title = "Conexión segura"; }
  else { ponerIcono(ic, "globo", 15); ic.className = ""; ic.title = "Conexión no segura"; }

  $("#chip-privada").hidden = !p.privada;
  $("#btn-atras").disabled = !p.puedeAtras;
  const adelante = $("#btn-adelante");
  adelante.hidden = !p.puedeAdelante; // solo aparece cuando sirve
  const recargar = $("#btn-recargar");
  recargar.dataset.i = p.cargando ? "cerrar" : "recargar";
  recargar.title = p.cargando ? "Detener (Esc)" : "Recargar (F5)";
  pintarIconos($("#nav"));

  const zoom = $("#btn-zoom");
  zoom.hidden = !p.zoom || p.zoom === 100;
  zoom.textContent = `${p.zoom}%`;

  const lectura = $("#btn-lectura");
  lectura.hidden = !(p.legible || p.leyendo);
  lectura.classList.toggle("activo", !!p.leyendo);
  lectura.title = p.leyendo ? "Salir del modo lectura (F9)" : "Modo lectura (F9)";
  $("#btn-traducir").hidden = !p.traducible || p.leyendo;

  // Pantalla dividida: marco de color en la mitad activa
  document.body.classList.toggle("dividida", !!E.dividida);
  document.body.classList.toggle("activa-der", !!E.dividida && E.par?.[1] === E.activa);
  $("#btn-dividir").classList.toggle("activo", !!E.dividida);
  $("#btn-dividir").title = E.dividida ? "Quitar pantalla dividida (Ctrl+Mayús+S)" : "Pantalla dividida (Ctrl+Mayús+S)";

  $("#btn-qr").hidden = !/^https?:/i.test(p.url || "") || p.nueva || p.error;
  $("#btn-qr").classList.toggle("activo", panel === "qr");

  const estrella = $("#btn-marcador");
  estrella.hidden = p.nueva || p.error;
  estrella.classList.toggle("marcado", !!E.marcado);
  estrella.title = E.marcado ? "Quitar de favoritos (Ctrl+D)" : "Añadir a favoritos (Ctrl+D)";

  // Progreso de carga
  const barra = $("#progreso");
  if (p.cargando && !barra.classList.contains("cargando")) {
    barra.classList.remove("fin"); void barra.offsetWidth; barra.classList.add("cargando");
  } else if (!p.cargando && barra.classList.contains("cargando")) {
    barra.classList.remove("cargando"); barra.classList.add("fin");
  }
}

let recienEnfocada = false;
dir.addEventListener("focus", () => {
  const p = actual();
  dir.value = p && !p.nueva && !p.url.startsWith("data:") ? p.url : "";
  dir.select();
  recienEnfocada = true;
});
dir.addEventListener("mouseup", (e) => { if (recienEnfocada) { e.preventDefault(); recienEnfocada = false; } });
dir.addEventListener("blur", () => {
  recienEnfocada = false;
  pintarBarra();
  // Un momento de margen: si pulsas una sugerencia, primero se usa y luego se cierra la lista
  setTimeout(() => { if (document.activeElement !== dir) api.hacer("sugerencias-ocultar"); }, 200);
});

// ---- Sugerencias mientras escribes ----
let escrito = "";
const pedirSugerencias = () => {
  const r = $("#omni").getBoundingClientRect();
  api.hacer("sugerir", { texto: dir.value, rect: { x: r.left, y: r.top, width: r.width, height: r.height } });
};
dir.addEventListener("input", () => { escrito = dir.value; pedirSugerencias(); });
dir.addEventListener("keydown", async (e) => {
  if (e.key === "ArrowDown" || e.key === "ArrowUp") {
    e.preventDefault();
    const r = await api.hacer("sugerencia-mover", e.key === "ArrowDown" ? 1 : -1);
    if (r?.volver) dir.value = escrito;
    else if (r?.texto) dir.value = r.texto;
    return;
  }
  if (e.key === "Enter" && dir.value.trim()) {
    e.preventDefault();
    const texto = dir.value;
    const usada = await api.hacer("sugerencia-elegir");
    if (!usada) api.hacer("navegar", texto);
    dir.blur();
  }
  if (e.key === "Escape") { api.hacer("sugerencias-ocultar"); dir.blur(); }
});
api.on("soltar-direccion", () => dir.blur());

$("#btn-atras").onclick = () => api.hacer("atras");
$("#btn-adelante").onclick = () => api.hacer("adelante");
$("#btn-recargar").onclick = () => api.hacer(actual()?.cargando ? "detener" : "recargar");
$("#btn-zoom").onclick = () => api.hacer("zoom", 0);
$("#btn-marcador").onclick = () => api.hacer("marcador");
$("#btn-qr").onclick = () => abrirPanel("qr");
$("#btn-nueva").onclick = () => api.hacer("nueva");
$("#btn-lectura").onclick = () => api.hacer("lectura");
$("#btn-traducir").onclick = () => api.hacer("traducir");
$("#btn-dividir").onclick = () => api.hacer("dividir");
$("#btn-menu").onclick = (e) => {
  const r = e.currentTarget.getBoundingClientRect();
  api.hacer("menu", { x: r.left, y: r.bottom + 4 });
};
// Doble clic en el hueco libre de la barra: pestaña nueva (como en Chrome… casi: Windows ya maximiza con el borde)
$("#pestanas").addEventListener("dblclick", (e) => { if (e.target.id === "pestanas" || e.target === lista) api.hacer("nueva"); });

// =====================================================
//  BUSCAR EN LA PÁGINA
// =====================================================
const tBuscar = $("#tira-buscar");
const inBuscar = $("#buscar-texto");
function abrirBuscar() {
  tBuscar.hidden = false;
  inBuscar.focus();
  inBuscar.select();
  if (inBuscar.value) api.hacer("buscar", { texto: inBuscar.value, nueva: true });
  medirArea();
}
function cerrarBuscar() {
  if (tBuscar.hidden) return;
  tBuscar.hidden = true;
  api.hacer("buscar", { texto: "" });
  $("#buscar-cuenta").textContent = "";
  medirArea();
}
inBuscar.addEventListener("input", () => api.hacer("buscar", { texto: inBuscar.value, nueva: true }));
inBuscar.addEventListener("keydown", (e) => {
  if (e.key === "Enter") api.hacer("buscar", { texto: inBuscar.value, adelante: !e.shiftKey, nueva: false });
  if (e.key === "Escape") cerrarBuscar();
});
$("#buscar-sig").onclick = () => api.hacer("buscar", { texto: inBuscar.value, adelante: true, nueva: false });
$("#buscar-ant").onclick = () => api.hacer("buscar", { texto: inBuscar.value, adelante: false, nueva: false });
$("#buscar-cerrar").onclick = cerrarBuscar;
api.on("abrir-buscar", abrirBuscar);
api.on("buscar-resultado", (r) => {
  const c = $("#buscar-cuenta");
  if (!r) { c.textContent = ""; return; }
  c.textContent = r.total ? `${r.actual} de ${r.total}` : "Sin resultados";
  c.classList.toggle("nada", !r.total && !!inBuscar.value);
});

// =====================================================
//  PERMISOS (cámara, ubicación…)
// =====================================================
function pintarPermiso() {
  const tira = $("#tira-permiso");
  const delActiva = permisosPend.filter((x) => x.pestanaId === E.activa);
  const antes = !tira.hidden;
  if (!delActiva.length) {
    tira.hidden = true;
  } else {
    const x = delActiva[0];
    const host = dominio(x.origen) || x.origen;
    tira.hidden = false;
    tira.innerHTML = `
      ${icono(x.texto.includes("ubicación") ? "globo" : "alerta", 17)}
      <span class="txt"><b>${esc(host)}</b> quiere ${esc(x.texto)}${delActiva.length > 1 ? ` <span class="texto-suave">(+${delActiva.length - 1})</span>` : ""}</span>
      ${x.privada ? "" : `<label><input type="checkbox" id="perm-recordar" checked> Recordar</label>`}
      <button class="boton" id="perm-no">Bloquear</button>
      <button class="boton principal" id="perm-si">Permitir</button>`;
    const responder = (permitir) => api.hacer("permiso", { id: x.id, permitir, recordar: !!$("#perm-recordar")?.checked });
    $("#perm-no").onclick = () => responder(false);
    $("#perm-si").onclick = () => responder(true);
  }
  if (antes !== !tira.hidden) medirArea();
}

// =====================================================
//  BOTONES DE LA DERECHA Y CAJÓN DE PANELES
// =====================================================
function pintarHerramientas() {
  const p = actual();
  // Descargas: solo aparece si hay alguna; número de activas + anillo de progreso
  const dl = $("#btn-descargas");
  dl.hidden = !descargas.length;
  const activas = descargas.filter((d) => d.estado === "descargando" || d.estado === "pausada");
  $(".insignia", dl).textContent = activas.length || "";
  const total = activas.reduce((s, d) => s + (d.total || 0), 0);
  const recibido = activas.reduce((s, d) => s + d.recibido, 0);
  dl.classList.toggle("descargando", activas.length > 0 && total > 0);
  dl.style.setProperty("--pct", total ? Math.round((recibido / total) * 100) : 0);

  const vpn = $("#btn-vpn");
  $(".punto", vpn).className = "punto " + vpnE.estado;
  vpn.title = { apagada: "VPN desactivada", conectando: "VPN: conectando…", conectada: `VPN: ${vpnE.nombre}`, error: "VPN: sin conexión" }[vpnE.estado];

  const escudo = $("#btn-escudo");
  escudo.classList.toggle("apagado", !E.bloqueoActivo || !E.bloqueoSitio);
  const n = p?.bloqueados || 0;
  $(".insignia", escudo).textContent = E.bloqueoActivo && n ? (n > 99 ? "99+" : n) : "";
  escudo.title = E.bloqueoActivo && !E.bloqueoSitio ? `Bloqueador desactivado en ${E.sitio}` : E.bloqueoActivo ? `Bloqueador: ${n} anuncios y rastreadores bloqueados aquí` : "Bloqueador desactivado";

  document.querySelectorAll("#herramientas [data-panel]").forEach((b) => b.classList.toggle("activo", b.dataset.panel === panel));
  $("#btn-qr").classList.toggle("activo", panel === "qr");
  pintarReproductor();
}

// ---- Mini reproductor: lo que suena en otra pestaña ----
function pintarReproductor() {
  const m = E.medio;
  const r = $("#reproductor");
  r.hidden = !m || m.visible;
  if (r.hidden) return;
  $("#rep-titulo").textContent = m.titulo || "Reproduciendo";
  $("#rep-artista").textContent = m.artista || "";
  $("#rep-info").title = `${m.titulo}${m.artista ? " · " + m.artista : ""}\nIr a la pestaña`;
  const ic = favicons.get(m.id);
  $("#rep-icono").hidden = !ic;
  if (ic && $("#rep-icono").getAttribute("src") !== ic) $("#rep-icono").src = ic;
  const play = $("#rep-play");
  ponerIcono(play, m.reproduciendo ? "pausa" : "play", 15);
  play.title = m.reproduciendo ? "Pausa" : "Reproducir";
  r.classList.toggle("sonando", m.reproduciendo);
  const vol = $("#rep-vol");
  ponerIcono(vol, m.silenciada || !m.volumen ? "silencio" : "altavoz", 15);
  vol.title = `Volumen de esta pestaña: ${m.silenciada ? "silenciada" : Math.round(m.volumen * 100) + " %"}`;
}
const medioAccion = (que) => E.medio && api.hacer("medio", { id: E.medio.id, que });
$("#rep-info").onclick = () => medioAccion("ir");
$("#rep-play").onclick = () => medioAccion("alternar");
$("#rep-ant").onclick = () => medioAccion("anterior");
$("#rep-sig").onclick = () => medioAccion("siguiente");
$("#rep-vol").onclick = (e) => {
  const r = e.currentTarget.getBoundingClientRect();
  if (E.medio) api.hacer("menu-volumen", { id: E.medio.id, x: r.left, y: r.bottom + 4 });
};

const TITULOS = { descargas: "Descargas", vpn: "VPN", escudo: "Bloqueador de anuncios", ajustes: "Ajustes", contrasenas: "Contraseñas", qr: "Abrir en el móvil" };
function abrirPanel(nombre) {
  if (panel === nombre) return cerrarPanel();
  panel = nombre;
  $("#cajon").hidden = false;
  $("#cajon-titulo").textContent = TITULOS[nombre];
  $("#cajon-icono").innerHTML = icono({ descargas: "descarga", vpn: "vpn", escudo: "escudoOk", ajustes: "ajustes", contrasenas: "llave", qr: "qr" }[nombre], 16);
  if (nombre === "vpn" && vpnE.estado === "apagada" && !ipReal) {
    api.hacer("vpn-ip").then((r) => { ipReal = r; if (panel === "vpn") pintarPanel(); });
  }
  pintarPanel();
  pintarHerramientas();
  medirArea();
}
function cerrarPanel() {
  if (!panel) return;
  panel = null;
  $("#cajon").hidden = true;
  pintarHerramientas();
  medirArea();
}
document.querySelectorAll("#herramientas [data-panel]").forEach((b) => (b.onclick = () => abrirPanel(b.dataset.panel)));
$("#btn-cerrar-cajon").onclick = cerrarPanel;
api.on("abrir-panel", (n) => { if (panel !== n) abrirPanel(n); });

function pintarPanel() {
  const c = $("#cajon-cuerpo");
  if (panel === "descargas") c.innerHTML = htmlDescargas();
  else if (panel === "vpn") c.innerHTML = htmlVpn();
  else if (panel === "escudo") c.innerHTML = htmlEscudo();
  else if (panel === "ajustes") return pintarAjustes(c);
  else if (panel === "contrasenas") return pintarContrasenas(c);
  else if (panel === "qr") return pintarQr(c);
  conectarPanel(c);
}

// ---- Descargas ----
const tam = (b) => {
  if (!b) return "0 B";
  const u = ["B", "KB", "MB", "GB"];
  const i = Math.min(3, Math.floor(Math.log(b) / Math.log(1024)));
  return `${(b / 1024 ** i).toFixed(i > 1 ? 1 : 0).replace(".", ",")} ${u[i]}`;
};
function htmlDescargas() {
  if (!descargas.length) return `<div class="vacio">${icono("descarga", 34)}<br>Aún no hay descargas.<br><span class="texto-suave">Se guardan en tu carpeta Descargas.</span></div>`;
  return descargas.map((d) => {
    const pct = d.total ? Math.round((d.recibido / d.total) * 100) : 0;
    const ext = (d.nombre.split(".").pop() || "").slice(0, 4).toUpperCase();
    const detalle = {
      descargando: `${tam(d.recibido)}${d.total ? " de " + tam(d.total) : ""} · ${tam(d.velocidad)}/s`,
      pausada: `En pausa · ${tam(d.recibido)}${d.total ? " de " + tam(d.total) : ""}`,
      completada: `${tam(d.total || d.recibido)} · Completada`,
      cancelada: "Cancelada",
      interrumpida: "Interrumpida",
    }[d.estado];
    const acciones = {
      descargando: `<button class="ib peq" data-dl="pausar" data-id="${d.id}" title="Pausar">${icono("pausa", 15)}</button><button class="ib peq" data-dl="cancelar" data-id="${d.id}" title="Cancelar">${icono("cerrar", 15)}</button>`,
      pausada: `<button class="ib peq" data-dl="reanudar" data-id="${d.id}" title="Reanudar">${icono("play", 15)}</button><button class="ib peq" data-dl="cancelar" data-id="${d.id}" title="Cancelar">${icono("cerrar", 15)}</button>`,
      completada: `<button class="ib peq" data-dl="carpeta" data-id="${d.id}" title="Mostrar en la carpeta">${icono("carpeta", 15)}</button>`,
    }[d.estado] || `<button class="ib peq" data-dl="quitar" data-id="${d.id}" title="Quitar de la lista">${icono("cerrar", 15)}</button>`;
    return `<div class="descarga ${d.estado}">
      <div class="ext">${esc(ext || "?")}</div>
      <div class="info">
        <div class="nombre" ${d.estado === "completada" ? `data-dl="abrir" data-id="${d.id}" title="Abrir"` : ""}>${esc(d.nombre)}</div>
        <div class="detalle">${detalle}</div>
        ${d.estado === "descargando" || d.estado === "pausada" ? `<div class="barra-dl"><i style="width:${pct}%"></i></div>` : ""}
      </div>
      <div class="acciones">${acciones}</div>
    </div>`;
  }).join("") + `<button class="boton ancho" data-accion="limpiar-descargas" style="margin-top:6px">${icono("papelera", 15)} Limpiar la lista</button>`;
}

// ---- VPN ----
const nombrePais = (c) => { try { return new Intl.DisplayNames(["es"], { type: "region" }).of(c); } catch { return c; } };
const bandera = (c) => (/^[A-Z]{2}$/.test(c || "") ? String.fromCodePoint(...[...c].map((x) => 0x1f1a5 + x.charCodeAt(0))) : "");
const lugar = (i) => [i?.ciudad, i?.pais && nombrePais(i.pais)].filter(Boolean).join(", ");
function htmlVpn() {
  const v = vpnE;
  const info = v.info || (v.estado === "apagada" ? ipReal : null);
  const titulo = {
    apagada: "Sin VPN",
    conectando: v.progreso != null ? `Conectando… ${v.progreso}%` : "Conectando…",
    conectada: "Protegido",
    error: "Sin conexión",
  }[v.estado];
  const sub = {
    apagada: info?.ok ? `Tu IP real es visible:<br><b>${bandera(info.pais)} ${esc(info.ip)}</b><br>${esc(lugar(info))}` : "Conexión directa",
    conectando: v.progreso != null ? "La primera vez puede tardar hasta un minuto." : esc(v.nombre),
    conectada: `Las webs te ven como:<br><b>${bandera(info?.pais)} ${esc(info?.ip)}</b><br>${esc(lugar(info))}`,
    error: "El servidor no responde. Las páginas no cargarán para que tu IP real no se filtre.",
  }[v.estado];
  const opciones = [{ nombre: null, detalle: "Conexión directa" }, ...CFG.vpn].map((s) => `
    <div class="opcion ${s.nombre === (v.nombre ?? null) ? "elegida" : ""}" data-vpn="${esc(s.nombre ?? "")}">
      <span class="radio"></span>
      <div><div>${esc(s.nombre ?? "Desactivada")}</div><div class="det">${esc(s.detalle)}</div></div>
    </div>`).join("");
  return `
    <div class="tarjeta-panel orbe-vpn">
      <div class="orbe ${v.estado}">${icono(v.estado === "conectada" ? "check" : v.estado === "error" ? "alerta" : "vpn", 30)}</div>
      <h3>${titulo}</h3>
      <div class="ip">${sub}</div>
    </div>
    <div class="titulo-seccion">Servidor</div>
    ${opciones}
    <p class="texto-suave" style="margin:12px 4px">La VPN afecta solo a este navegador. Tor es el más anónimo pero lento; WARP es rápido pero mantiene tu país.</p>`;
}

// ---- Escudo ----
function htmlEscudo() {
  const n = actual()?.bloqueados || 0;
  return `
    <div class="tarjeta-panel" style="text-align:center">
      <div class="numero-grande ${E.bloqueoActivo ? "" : "apagado"}">${E.bloqueoActivo ? n : "—"}</div>
      <div class="texto-suave" style="margin-top:6px">anuncios y rastreadores bloqueados en esta página</div>
    </div>
    <div class="tarjeta-panel fila-ajuste">
      <div><b>Bloqueador ${E.bloqueoActivo ? "activado" : "desactivado"}</b><span class="texto-suave">${E.bloqueadosTotal || 0} bloqueados desde que abriste el navegador</span></div>
      <label class="interruptor"><input type="checkbox" data-accion="bloqueo" ${E.bloqueoActivo ? "checked" : ""}><span></span></label>
    </div>
    ${E.sitio ? `<div class="tarjeta-panel fila-ajuste">
      <div><b>Bloquear en ${esc(E.sitio)}</b><span class="texto-suave">${E.bloqueoSitio ? "Activado en este sitio" : "Desactivado solo en este sitio"}</span></div>
      <label class="interruptor"><input type="checkbox" data-accion="bloqueo-sitio" ${E.bloqueoSitio ? "checked" : ""} ${E.bloqueoActivo ? "" : "disabled"}><span></span></label>
    </div>` : ""}
    <p class="texto-suave" style="margin:4px">Usa las listas EasyList y EasyPrivacy (las mismas que uBlock Origin), actualizadas cada 3 días. Si una web no funciona bien, desactívalo un momento.</p>`;
}

// ---- Código QR de la página ----
let qrUrl = "";
async function pintarQr(c) {
  const r = await api.hacer("qr");
  if (panel !== "qr") return;
  qrUrl = r.url || "";
  c.innerHTML = r.imagen ? `
    <div class="tarjeta-panel qr">
      <img src="${r.imagen}" alt="Código QR de la página">
      <b>${esc(r.titulo || "")}</b>
      <span class="texto-suave">${esc(r.url)}</span>
    </div>
    <p class="nota">Apunta con la cámara del móvil al código y toca el enlace que aparece: se abre esta misma página allí.</p>
    <button class="boton ancho" data-accion="qr-copiar" style="margin-top:12px">${icono("copiar", 15)} Copiar enlace</button>`
    : `<div class="vacio">${icono("qr", 34)}<br>${esc(r.error)}</div>`;
  conectarPanel(c);
}

// ---- Contraseñas ----
async function pintarContrasenas(c) {
  const g = await api.hacer("contrasenas");
  if (panel !== "contrasenas") return;
  c.innerHTML = `
    <div class="tarjeta-panel texto-suave" style="line-height:1.5">
      Cifradas con Windows: solo tu usuario puede leerlas. Para rellenar, haz clic en el campo de usuario o contraseña de la web.
    </div>
    ${g.cuentas.length ? g.cuentas.map((x) => `
      <div class="fila-lista cuenta">
        <span class="sitio"><b>${esc(x.sitio)}</b><br><span class="texto-suave">${esc(x.usuario || "(sin usuario)")}</span></span>
        <button class="ib peq" data-pw-copiar="${esc(x.id)}" title="Copiar contraseña">${icono("copiar", 15)}</button>
        <button class="ib peq" data-pw-borrar="${esc(x.id)}" title="Borrar">${icono("papelera", 15)}</button>
      </div>`).join("") : `<div class="vacio">${icono("llave", 34)}<br>Aún no hay contraseñas.<br><span class="texto-suave">Al iniciar sesión en una web te propondré guardarla.</span></div>`}
    ${g.nunca.length ? `<div class="titulo-seccion">Nunca guardar en</div>` + g.nunca.map((x) => `
      <div class="fila-lista">
        <span class="sitio">${esc(x.sitio)}</span>
        <button class="ib peq" data-pw-nunca="${esc(x.origen)}" title="Quitar de la lista">${icono("cerrar", 14)}</button>
      </div>`).join("") : ""}`;
  c.querySelectorAll("[data-pw-copiar]").forEach((b) => (b.onclick = async () => {
    if (await api.hacer("contrasena-copiar", b.dataset.pwCopiar)) mostrarAviso(`${icono("check", 16)}<span class="txt">Contraseña copiada al portapapeles</span>`, 3000);
  }));
  c.querySelectorAll("[data-pw-borrar]").forEach((b) => (b.onclick = async () => {
    if (b.dataset.confirmar) { await api.hacer("contrasena-borrar", b.dataset.pwBorrar); pintarPanel(); return; }
    b.dataset.confirmar = "1"; b.classList.add("peligro-ib"); b.title = "Pulsa otra vez para borrar";
    setTimeout(() => { delete b.dataset.confirmar; b.classList.remove("peligro-ib"); b.title = "Borrar"; }, 3000);
  }));
  c.querySelectorAll("[data-pw-nunca]").forEach((b) => (b.onclick = async () => { await api.hacer("contrasena-nunca-quitar", b.dataset.pwNunca); pintarPanel(); }));
}

// Tira "¿Guardar la contraseña?" (solo la de la pestaña que estás viendo)
let pwPendientes = [];
function pintarTiraContrasena() {
  const tira = $("#tira-contrasena");
  const x = pwPendientes.find((p) => p.pestanaId === E.activa);
  const antes = !tira.hidden;
  tira.hidden = !x;
  if (x) {
    tira.innerHTML = `
      ${icono("llave", 17)}
      <span class="txt">¿${x.actualizar ? "Actualizar" : "Guardar"} la contraseña${x.usuario ? ` de <b>${esc(x.usuario)}</b>` : ""} en <b>${esc(x.sitio)}</b>?</span>
      <button class="boton" data-pw="nunca">Nunca en este sitio</button>
      <button class="boton" data-pw="no">Ahora no</button>
      <button class="boton principal" data-pw="guardar">${x.actualizar ? "Actualizar" : "Guardar"}</button>`;
    tira.querySelectorAll("[data-pw]").forEach((b) => (b.onclick = () => api.hacer("contrasena-responder", { pestanaId: x.pestanaId, que: b.dataset.pw })));
  }
  if (antes !== !tira.hidden) medirArea();
}
api.on("contrasena", (l) => { pwPendientes = l; pintarTiraContrasena(); });

// ---- Ajustes ----
let confirmarBorrado = false;
async function pintarAjustes(c) {
  const [guardados, rend, act] = await Promise.all([api.hacer("permisos-guardados"), api.hacer("rendimiento"), api.hacer("actualizacion-estado")]);
  if (panel !== "ajustes") return;
  const opcionesDormir = [[0, "Nunca"], [5, "5 minutos"], [15, "15 minutos"], [30, "30 minutos"], [60, "1 hora"]]
    .map(([v, t]) => `<option value="${v}" ${Number(ajustes.dormirMin) === v ? "selected" : ""}>${t}</option>`).join("");
  const seccion = (ic, t) => `<div class="titulo-seccion">${icono(ic, 14)}<span>${t}</span></div>`;
  const interruptor = (clave, on) => `<label class="interruptor"><input type="checkbox" data-ajuste="${clave}" ${on ? "checked" : ""}><span></span></label>`;
  const fila = (titulo, desc, control) =>
    `<div class="fila"><div class="fila-texto"><b>${titulo}</b>${desc ? `<span class="texto-suave">${desc}</span>` : ""}</div>${control}</div>`;
  const teclas = (s) => s.split(" · ").map((c) => c.split(" ").map((k) => `<kbd>${k}</kbd>`).join("")).join('<span class="o">o</span>');
  const atajos = [
    ["Nueva pestaña", "Ctrl T"], ["Pestaña privada", "Ctrl Mayús N"], ["Reabrir pestaña cerrada", "Ctrl Mayús T"],
    ["Ir a la pestaña 1…9", "Ctrl 1…9"], ["Barra de direcciones", "Ctrl L"], ["Buscar en la página", "Ctrl F"],
    ["Pantalla dividida", "Ctrl Mayús S"], ["Recortar y marcar captura", "Ctrl Mayús X"], ["Modo lectura", "F9"], ["Acercar · alejar", "Ctrl + · Ctrl −"],
    ["Zoom normal", "Ctrl 0"], ["Descargas", "Ctrl J"], ["Pantalla completa", "F11"],
  ];
  const fondoTipo = CFG.fondo?.tipo || "pintura";
  c.innerHTML = `
    ${seccion("paleta", "Aspecto")}
    <div class="grupo">
      <div class="fila columna">
        <span class="etiqueta-fila">Tema</span>
        <div class="segmentos">
          ${[["claro", "Claro"], ["oscuro", "Oscuro"], ["sistema", "Sistema"]].map(([v, t]) =>
            `<button data-tema="${v}" class="${(CFG.temaElegido || "claro") === v ? "elegido" : ""}">${t}</button>`).join("")}
        </div>
      </div>
      <div class="fila columna">
        <span class="etiqueta-fila">Fondo de la barra</span>
        <div class="muestras">
          ${[["pintura", "Pintura"], ["imagen", "Imagen"], ["liso", "Liso"]].map(([v, t]) =>
            `<button data-fondo="${v}" class="muestra ${fondoTipo === v ? "elegido" : ""}"><i class="m-${v}">${v === "imagen" && !CFG.fondo?.url ? icono("imagen", 18) : ""}</i><span>${t}</span></button>`).join("")}
        </div>
        <button class="boton ancho" data-accion="fondo-elegir">${icono("imagen", 15)} Elegir imagen…</button>
        <span class="texto-suave">Una foto o un fondo anime tuyo. También sale en la pestaña nueva.</span>
      </div>
    </div>

    ${seccion("ajustes", "General")}
    <div class="grupo">
      ${fila("Sugerencias de búsqueda", "Tu buscador propone búsquedas mientras escribes (recibe lo que tecleas). Nunca en pestañas privadas.", interruptor("sugerenciasRed", ajustes.sugerenciasRed ?? true))}
      ${fila("Reabrir mis pestañas", "Al abrir el navegador vuelven las de la última vez.", interruptor("restaurar", ajustes.restaurar))}
    </div>

    ${seccion("musica", "Multimedia")}
    <div class="grupo">
      ${fila("Imagen en imagen automática", "Si cambias de pestaña con un vídeo sonando, sigue en una ventanita flotante; al volver, regresa a su sitio.", interruptor("pipAuto", ajustes.pipAuto ?? true))}
      ${fila("Bloquear vídeos que se reproducen solos", "Solo suenan cuando tocas la página. Se aplica a las pestañas que abras desde ahora.", interruptor("bloquearAutoplay", ajustes.bloquearAutoplay ?? true))}
    </div>
    <p class="nota">Volumen de cada pestaña: botón derecho en la pestaña → Volumen, o el altavoz del reproductor de la barra.</p>

    ${seccion("rayo", "Rendimiento")}
    <div class="grupo">
      <div class="fila">
        <div class="fila-texto"><span class="cifra">${rend.memoriaMB}<small> MB en uso</small></span>
          <span class="texto-suave">${rend.despiertas} ${rend.despiertas === 1 ? "pestaña activa" : "pestañas activas"} · ${rend.dormidas} ${rend.dormidas === 1 ? "dormida" : "dormidas"}</span></div>
        <button class="boton" data-accion="dormir-fondo" ${rend.despiertas > 1 ? "" : "disabled"}>Dormir ya</button>
      </div>
      ${fila("Dormir pestañas sin usar", "Liberan memoria y se recargan donde estabas al volver.", `<select data-ajuste="dormirMin">${opcionesDormir}</select>`)}
    </div>
    <p class="nota">En segundo plano las pestañas ocultas se frenan solas; minimizado 5 minutos se duermen, y si al PC le falta memoria se duermen las más antiguas.</p>

    ${seccion("candado", "Privacidad")}
    <div class="grupo">
      <div class="fila columna">
        <b>Permisos de sitios</b>
        ${guardados.length ? guardados.map((g) => `
          <div class="fila-lista">
            <span class="sitio" title="${esc(g.origen)}">${esc(dominio(g.origen) || g.origen)}</span>
            <span class="etiqueta ${g.permitido ? "si" : "no"}">${esc(g.nombre)}: ${g.permitido ? "sí" : "no"}</span>
            <button class="ib peq" data-olvidar="${esc(g.origen)}" data-clave="${esc(g.clave)}" title="Olvidar">${icono("cerrar", 14)}</button>
          </div>`).join("") : `<span class="texto-suave">Ningún sitio tiene permisos guardados.</span>`}
      </div>
      ${fila("Borrar datos al cerrar", "Cookies, caché y datos de las webs se borran cada vez que cierras el navegador.", interruptor("borrarAlCerrar", ajustes.borrarAlCerrar))}
      ${ajustes.borrarAlCerrar ? `
      <div class="fila columna">
        <span class="etiqueta-fila">Mantener la sesión iniciada en</span>
        ${(ajustes.mantenerSitios || []).map((h) => `
          <div class="fila-lista">
            <span class="sitio">${esc(h)}</span>
            <button class="ib peq" data-mantener-quitar="${esc(h)}" title="Quitar">${icono("cerrar", 14)}</button>
          </div>`).join("") || `<span class="texto-suave">Ningún sitio: se cerrarán todas tus sesiones.</span>`}
        ${E.sitio && !(ajustes.mantenerSitios || []).includes(E.sitio) && !actual()?.privada
          ? `<button class="boton ancho" data-mantener-anadir="${esc(E.sitio)}">Mantener ${esc(E.sitio)}</button>` : ""}
      </div>` : ""}
      <div class="fila columna">
        <button class="boton peligro ancho ${confirmarBorrado ? "confirmar" : ""}" data-accion="borrar-datos">
          ${icono("papelera", 15)} ${confirmarBorrado ? "Pulsa otra vez para confirmar" : "Borrar cookies y caché ahora"}
        </button>
        <span class="texto-suave">Cerrará tus sesiones en las webs. Favoritos y ajustes se mantienen.</span>
      </div>
    </div>

    ${seccion("lapiz", "Personalizar")}
    <div class="grupo">
      <div class="fila columna">
        <span class="texto-suave">Nombre, colores, buscador, página de inicio y servidores VPN.</span>
        <div class="dos-botones">
          <button class="boton" data-accion="editar-config">Editar configuración</button>
          <button class="boton" data-accion="reiniciar">Reiniciar</button>
        </div>
      </div>
    </div>

    ${seccion("teclado", "Atajos")}
    <div class="grupo atajos">
      ${atajos.map(([t, k]) => `<div class="fila-atajo"><span>${t}</span><span class="teclas">${teclas(k)}</span></div>`).join("")}
    </div>

    ${seccion("info", "Acerca de")}
    <div class="grupo acerca">
      <img src="../paginas/logo.png" alt="" class="logo-ajustes">
      <b class="nombre-app">${esc(CFG.nombre)}</b>
      <span class="version">Versión ${esc(versiones.app)}</span>
      <span class="texto-suave" id="texto-act">${textoActualizacion(act)}</span>
      ${act.estado === "lista"
        ? `<button class="boton principal" data-accion="actualizacion-instalar">Reiniciar y actualizar</button>`
        : `<button class="boton" data-accion="actualizacion-buscar" ${act.disponible ? "" : "disabled"}>Buscar actualizaciones</button>`}
      <span class="motor">Chromium ${esc(versiones.chromium)} · Electron ${esc(versiones.electron)}</span>
    </div>`;
  conectarPanel(c);
}

// Clics dentro de los paneles
function conectarPanel(c) {
  c.querySelectorAll("[data-fondo]").forEach((b) => (b.onclick = () => api.hacer("fondo", b.dataset.fondo)));
  c.querySelectorAll("[data-tema]").forEach((b) => (b.onclick = () => api.hacer("ajuste", { clave: "tema", valor: b.dataset.tema })));
  c.querySelectorAll("[data-dl]").forEach((b) => (b.onclick = () => api.hacer("descarga", { id: Number(b.dataset.id), que: b.dataset.dl })));
  c.querySelectorAll("[data-vpn]").forEach((o) => (o.onclick = () => { api.hacer("vpn", o.dataset.vpn || null); }));
  c.querySelectorAll("[data-olvidar]").forEach((b) => (b.onclick = async () => {
    await api.hacer("permiso-olvidar", { origen: b.dataset.olvidar, clave: b.dataset.clave });
    pintarPanel();
  }));
  c.querySelectorAll("[data-ajuste]").forEach((el) => (el.onchange = () => {
    const clave = el.dataset.ajuste;
    const valor = el.type === "checkbox" ? el.checked : Number(el.value);
    ajustes[clave] = valor;
    api.hacer("ajuste", { clave, valor });
    if (clave === "borrarAlCerrar") pintarPanel(); // muestra u oculta la lista de sitios
  }));
  const mantener = async (sitio, quitar) => {
    ajustes.mantenerSitios = await api.hacer("mantener-sitio", { sitio, quitar });
    pintarPanel();
  };
  c.querySelectorAll("[data-mantener-quitar]").forEach((b) => (b.onclick = () => mantener(b.dataset.mantenerQuitar, true)));
  c.querySelectorAll("[data-mantener-anadir]").forEach((b) => (b.onclick = () => mantener(b.dataset.mantenerAnadir, false)));
  c.querySelectorAll("[data-accion]").forEach((el) => {
    const a = el.dataset.accion;
    const fn = {
      "limpiar-descargas": () => api.hacer("descargas-limpiar"),
      "qr-copiar": () => { api.hacer("copiar-texto", qrUrl); mostrarAviso(`${icono("check", 16)}<span class="txt">Enlace copiado</span>`, 2500); },
      bloqueo: () => api.hacer("bloqueo", el.checked),
      "editar-config": () => api.hacer("editar-config"),
      "fondo-elegir": () => api.hacer("fondo-elegir"),
      "bloqueo-sitio": () => api.hacer("bloqueo-sitio"),
      "actualizacion-buscar": () => api.hacer("actualizacion-buscar"),
      "actualizacion-instalar": () => api.hacer("actualizacion-instalar"),
      "dormir-fondo": async () => {
        const n = await api.hacer("dormir-fondo");
        mostrarAviso(`${icono("check", 16)}<span class="txt">${n ? `${n} ${n === 1 ? "pestaña dormida" : "pestañas dormidas"}: memoria liberada` : "No había pestañas que dormir"}</span>`, 4000);
        setTimeout(() => { if (panel === "ajustes") pintarPanel(); }, 800);
      },
      reiniciar: () => api.hacer("reiniciar"),
      "borrar-datos": async () => {
        if (!confirmarBorrado) { confirmarBorrado = true; pintarPanel(); setTimeout(() => { confirmarBorrado = false; if (panel === "ajustes") pintarPanel(); }, 4000); return; }
        confirmarBorrado = false;
        await api.hacer("borrar-datos");
        mostrarAviso(`${icono("check", 16)}<span class="txt">Cookies y caché borradas</span>`);
        pintarPanel();
      },
    }[a];
    if (!fn) return;
    if (el.type === "checkbox") el.onchange = fn;
    else el.onclick = fn;
  });
}

// ---- Avisos ----
let temporizadorAviso = null;
function mostrarAviso(html, ms = 6000) {
  const a = $("#aviso");
  a.innerHTML = html + `<button class="ib peq" id="aviso-cerrar" title="Cerrar">${icono("cerrar", 14)}</button>`;
  $("#aviso-cerrar", a).onclick = ocultarAviso;
  const antes = a.hidden;
  a.hidden = false;
  if (antes) medirArea();
  clearTimeout(temporizadorAviso);
  temporizadorAviso = setTimeout(ocultarAviso, ms);
  return a;
}
function ocultarAviso() {
  const a = $("#aviso");
  clearTimeout(temporizadorAviso);
  if (a.hidden) return;
  a.hidden = true;
  medirArea();
}


function pintarEspera() {
  const caja = $("#espera");
  caja.hidden = !E.esperando;
  if (caja.hidden) return;
  const conectando = vpnE.estado === "conectando" && vpnE.nombre;
  $("#espera-texto").textContent = conectando
    ? `Conectando a ${vpnE.nombre}…${vpnE.progreso != null ? ` ${vpnE.progreso}%` : ""}`
    : "Preparando…";
  caja.querySelector(".texto-suave").hidden = !conectando;
}

function pintarTodo() {
  pintarEspera();
  pintarTiraContrasena();
  pintarPestanas();
  pintarBarra();
  pintarHerramientas();
  pintarPermiso();
  if (panel === "escudo") pintarPanel();
}

// =====================================================
//  POSICIÓN DE LA PÁGINA (el proceso principal coloca la web encima)
// =====================================================
let ultimaArea = "";
function medirArea() {
  requestAnimationFrame(() => {
    const r = $("#area-pagina").getBoundingClientRect();
    const a = { x: r.left, y: r.top, width: r.width, height: r.height };
    const clave = JSON.stringify(a);
    if (clave !== ultimaArea) { ultimaArea = clave; api.hacer("area", a); }
  });
}
new ResizeObserver(medirArea).observe($("#area-pagina"));
window.addEventListener("resize", medirArea);

// Esc: cierra la búsqueda o el panel
document.addEventListener("keydown", (e) => {
  if (e.key !== "Escape") return;
  if (!tBuscar.hidden) cerrarBuscar();
  else if (panel) cerrarPanel();
});

// =====================================================
//  MENSAJES DEL PROCESO PRINCIPAL
// =====================================================
api.on("estado", (e) => {
  const antes = E.activa;
  const urlAntes = actual()?.url;
  E = e;
  if (antes !== E.activa && !tBuscar.hidden) cerrarBuscar();
  // Si la barra tiene el foco pero no estás escribiendo en ella y cambia la página:
  // en una pestaña nueva se vacía (lista para escribir); en otra web se suelta
  if (document.activeElement === dir && (antes !== E.activa || urlAntes !== actual()?.url) &&
      (!dir.value || dir.value === urlAntes)) {
    if (actual()?.nueva) dir.value = "";
    else dir.blur();
  }
  pintarTodo();
  if (panel === "qr" && (antes !== E.activa || urlAntes !== actual()?.url)) pintarPanel();
});
api.on("favicon", ({ id, favicon }) => {
  if (favicon) favicons.set(id, favicon); else favicons.delete(id);
  pintarPestanas();
  pintarReproductor();
});
api.on("marcadores", (m) => { marcadores = m; pintarBarra(); });
api.on("permisos", (p) => { permisosPend = p; pintarPermiso(); });
api.on("vpn", (v) => {
  vpnE = v;
  if (v.estado !== "apagada") ipReal = null;
  pintarEspera();
  pintarHerramientas();
  if (panel === "vpn") pintarPanel();
});
api.on("descargas", (d) => {
  const nuevas = d.length > descargas.length;
  descargas = d;
  pintarHerramientas();
  if (panel === "descargas") pintarPanel();
  if (nuevas) {
    const b = $("#btn-descargas");
    b.classList.remove("pulso"); void b.offsetWidth; b.classList.add("pulso");
  }
});
api.on("descarga-terminada", (d) => {
  if (d.estado !== "completada") return;
  const a = mostrarAviso(`${icono("check", 16)}<span class="txt" title="${esc(d.nombre)}">Descargado: <b>${esc(d.nombre)}</b></span><button class="boton principal" id="aviso-abrir">Abrir</button><button class="boton" id="aviso-carpeta">Mostrar en carpeta</button>`);
  $("#aviso-abrir", a).onclick = () => { api.hacer("descarga", { id: d.id, que: "abrir" }); ocultarAviso(); };
  $("#aviso-carpeta", a).onclick = () => { api.hacer("descarga", { id: d.id, que: "carpeta" }); ocultarAviso(); };
});
// ---- Actualizaciones ----
function textoActualizacion(a) {
  return {
    inactivo: a.disponible ? "Se buscan versiones nuevas automáticamente." : "Actualizaciones: solo en la versión instalada.",
    buscando: "Buscando actualizaciones…",
    "al-dia": "Tienes la última versión.",
    descargando: `Descargando la versión ${esc(a.version)}… ${a.progreso || 0}%`,
    lista: `Versión ${esc(a.version)} lista. Se instalará al cerrar, o pulsa Reiniciar.`,
    error: "No se pudo comprobar (sin conexión o sin servidor de actualizaciones).",
  }[a.estado] || "";
}
let avisadaVersion = null;
api.on("actualizacion", (a) => {
  if (panel === "ajustes") pintarPanel();
  if (a.estado === "lista" && avisadaVersion !== a.version) {
    avisadaVersion = a.version;
    const av = mostrarAviso(`${icono("descarga", 16)}<span class="txt">Hay una versión nueva (<b>${esc(a.version)}</b>) lista para instalar.</span><button class="boton principal" id="aviso-actualizar">Reiniciar y actualizar</button>`, 20000);
    $("#aviso-actualizar", av).onclick = () => api.hacer("actualizacion-instalar");
  }
});

api.on("captura", ({ nombre }) => {
  if (!nombre) { mostrarAviso(`${icono("check", 16)}<span class="txt">Captura copiada al portapapeles</span>`, 3000); return; }
  const a = mostrarAviso(`${icono("check", 16)}<span class="txt">Captura copiada y guardada en Descargas: <b>${esc(nombre)}</b></span><button class="boton principal" id="cap-abrir">Abrir</button><button class="boton" id="cap-carpeta">Mostrar en carpeta</button>`);
  $("#cap-abrir", a).onclick = () => { api.hacer("captura-abrir", "abrir"); ocultarAviso(); };
  $("#cap-carpeta", a).onclick = () => { api.hacer("captura-abrir", "carpeta"); ocultarAviso(); };
});
api.on("aviso", (texto) => mostrarAviso(`${icono("alerta", 16)}<span class="txt">${esc(texto)}</span>`, 5000));
api.on("enfocar-direccion", () => { dir.focus(); dir.select(); });

// =====================================================
//  ARRANQUE
// =====================================================
(async () => {
  pintarIconos();

  const d = await api.hacer("inicial");
  CFG = d.config;
  marcadores = d.marcadores;
  descargas = d.descargas;
  permisosPend = d.permisos;
  vpnE = d.vpn;
  ajustes = d.ajustes;
  versiones = d.versiones;
  for (const f of d.favicons) favicons.set(f.id, f.favicon);

  aplicarTema({ colores: CFG.colores, tema: CFG.tema, elegido: CFG.temaElegido });
  document.title = CFG.nombre;

  // Favoritos de la versión 1 (se guardaban aquí)
  const antiguos = localStorage.getItem("marcadores");
  if (antiguos) {
    try { await api.hacer("marcadores-importar", JSON.parse(antiguos)); } catch { /* ignorar */ }
    localStorage.removeItem("marcadores");
  }
  for (const k of ["bloqueo", "vpn", "plegado"]) localStorage.removeItem(k);

  E = d.estado;
  pintarTodo();
  medirArea();
})();
