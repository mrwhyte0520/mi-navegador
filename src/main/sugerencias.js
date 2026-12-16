// Sugerencias de la barra de direcciones: pestaÃ±as abiertas, favoritos y bÃºsquedas.
// Se dibujan en una capa propia (otra vista) que flota encima de la pÃ¡gina.
const { WebContentsView, ipcMain, session } = require("electron");
const path = require("path");

const ALTO_FILA = 38;
const MAX_FILAS = 8;

let win = null;
let capa = null;
let lista = [];
let sel = -1;
let visible = false;
let peticion = 0;
let ctx = null; // { pestanas(), marcadores(), cfg, ajustes(), elegir(item) }
const cacheRed = new Map();

function iniciar(opciones) {
  ({ ventana: win, ...ctx } = opciones);
  ipcMain.on("sugerencia-elegir", (e, i) => {
    if (!capa || e.sender !== capa.webContents) return;
    elegir(Number(i));
  });
  ipcMain.on("sugerencia-quitar", (e) => {
    if (capa && e.sender === capa.webContents) ocultar();
  });
}

function crearCapa() {
  capa = new WebContentsView({
    webPreferences: {
      preload: path.join(__dirname, "..", "ui", "preload-sugerencias.js"),
      sandbox: true, contextIsolation: true, nodeIntegration: false, spellcheck: false,
    },
  });
  capa.setBackgroundColor("#00000000");
  capa.webContents.loadFile(path.join(__dirname, "..", "ui", "sugerencias.html"));
  capa.webContents.on("will-navigate", (e) => e.preventDefault());
  capa.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  capa.setVisible(false);
  win.contentView.addChildView(capa);
}

const dominio = (u) => { try { return new URL(u).hostname.replace(/^www\./, ""); } catch { return ""; } };
const pareceUrl = (t) => /^[a-z]+:\/\//i.test(t) || /^localhost(:\d+)?(\/|$)/.test(t) ||
  (!t.includes(" ") && /^[^\s]+\.[a-z]{2,}(:\d+)?(\/.*)?$/i.test(t));

// Busca el texto en tÃ­tulo y direcciÃ³n (todas las palabras deben aparecer)
function coincide(texto, ...campos) {
  const palabras = texto.toLowerCase().split(/\s+/).filter(Boolean);
  const todo = campos.join(" ").toLowerCase();
  return palabras.every((w) => todo.includes(w));
}

function locales(texto, privada) {
  const t = texto.trim();
  const items = [];
  items.push(pareceUrl(t)
    ? { tipo: "url", texto: t, detalle: "Ir a la direcciÃ³n" }
    : { tipo: "buscar", texto: t, detalle: "Buscar" });
  const vistas = new Set();
  for (const p of ctx.pestanas()) {
    if (p.nueva || p.activa || p.privada !== privada || !coincide(t, p.titulo, p.url)) continue;
    items.push({ tipo: "pestana", id: p.id, texto: p.titulo || p.url, url: p.url, detalle: "Cambiar a esta pestaÃ±a" });
    vistas.add(p.url);
    if (items.length >= 4) break;
  }
  if (!privada) {
    let n = 0;
    for (const m of ctx.marcadores()) {
      if (vistas.has(m.url) || !coincide(t, m.titulo, m.url)) continue;
      items.push({ tipo: "favorito", texto: m.titulo || dominio(m.url), url: m.url, detalle: dominio(m.url) });
      if (++n >= 3) break;
    }
  }
  return items;
}

// Sugerencias del buscador (solo con DuckDuckGo o Google, y nunca en privada)
async function remotas(texto) {
  const b = ctx.cfg.buscador || "";
  let url = null;
  if (b.includes("duckduckgo.")) url = `https://duckduckgo.com/ac/?type=list&kl=es-es&q=${encodeURIComponent(texto)}`;
  else if (b.includes("google.")) url = `https://suggestqueries.google.com/complete/search?client=firefox&hl=es&q=${encodeURIComponent(texto)}`;
  if (!url) return [];
  if (cacheRed.has(url)) return cacheRed.get(url);
  const r = await session.defaultSession.fetch(url, { signal: AbortSignal.timeout(2500) });
  const j = await r.json();
  const res = (Array.isArray(j?.[1]) ? j[1] : []).filter((s) => typeof s === "string").slice(0, 6);
  if (cacheRed.size > 200) cacheRed.clear();
  cacheRed.set(url, res);
  return res;
}

async function sugerir({ texto, rect, privada }) {
  const t = String(texto || "").slice(0, 300);
  const n = ++peticion;
  if (!t.trim()) return ocultar();
  lista = locales(t, !!privada);
  sel = -1;
  mostrar(rect);
  const permitido = !privada && (ctx.ajustes().sugerenciasRed ?? true) && !pareceUrl(t.trim()) && t.trim().length > 1;
  if (!permitido) return;
  try {
    const extra = await remotas(t.trim());
    if (n !== peticion || !visible) return; // ya escribiste otra cosa
    const ya = new Set(lista.filter((x) => x.tipo === "buscar").map((x) => x.texto.toLowerCase()));
    for (const s of extra) {
      if (ya.has(s.toLowerCase()) || lista.length >= MAX_FILAS) continue;
      lista.push({ tipo: "buscar", texto: s, detalle: "" });
    }
    mostrar(rect);
  } catch { /* sin conexiÃ³n: solo las locales */ }
}

let ultimoRect = null;
function mostrar(rect) {
  if (!win || win.isDestroyed()) return;
  if (!capa) crearCapa();
  if (rect) ultimoRect = rect;
  const r = ultimoRect;
  if (!r) return;
  const ancho = Math.max(Math.round(r.width), 460);
  const [anchoVentana] = win.getContentSize();
  const x = Math.max(4, Math.min(Math.round(r.x), anchoVentana - ancho - 4));
  const alto = lista.length * ALTO_FILA + 16 + 14; // filas + relleno + sombra
  capa.setBounds({ x: x - 7, y: Math.round(r.y + r.height + 2), width: ancho + 14, height: alto });
  capa.webContents.send("lista", { lista, sel, colores: ctx.cfg.colores, tema: ctx.cfg.temaEfectivo });
  if (!visible) {
    win.contentView.addChildView(capa); // encima de todo
    capa.setVisible(true);
    visible = true;
  }
}

function ocultar() {
  peticion++;
  if (!visible) return;
  visible = false;
  capa?.setVisible(false);
  lista = [];
  sel = -1;
}

// Flechas â†‘â†“: cambia la fila elegida; devuelve el texto para poner en la barra
function mover(paso) {
  if (!visible || !lista.length) return null;
  sel = sel + paso;
  if (sel < -1) sel = lista.length - 1;
  if (sel >= lista.length) sel = -1;
  capa.webContents.send("lista", { lista, sel, colores: ctx.cfg.colores, tema: ctx.cfg.temaEfectivo });
  return sel === -1 ? { volver: true } : { texto: lista[sel].url || lista[sel].texto };
}

// Intro o clic: usar la fila elegida (devuelve false si no habÃ­a ninguna)
function elegir(i = sel) {
  const item = lista[i];
  ocultar();
  if (!item) return false;
  ctx.elegir(item);
  return true;
}

module.exports = { iniciar, sugerir, ocultar, mover, elegir };
