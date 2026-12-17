// Multimedia: mini reproductor de la barra, volumen por pestaña e imagen en imagen automática.
const { ipcMain, Menu } = require("electron");
const path = require("path");
const datos = require("./datos");

const PRELOAD = path.join(__dirname, "..", "paginas", "preload-medios.js");
const MUNDO = 1002; // mundo aislado para leer el título de la canción sin que la web lo falsee
const VOLUMENES = [1, 0.75, 0.5, 0.25, 0.1];

let ctx = null; // { ventana, porWebContents, lista, visibles, cambio, silenciar }

function registrarSesion(ses) {
  ses.registerPreloadScript({ type: "frame", filePath: PRELOAD });
}

function iniciar(opciones) {
  ctx = opciones;
  // Cada marco pregunta al empezar con qué volumen tiene que sonar
  ipcMain.on("mn-medios:volumen", (e) => {
    try { e.returnValue = ctx.porWebContents(e.sender)?.volumen ?? 1; } catch { e.returnValue = 1; }
  });
}

// Eventos de cada pestaña
function vigilar(p, wc) {
  p.volumen ??= 1;
  wc.on("media-started-playing", () => {
    p.reproduciendo = true;
    p.medioHora = Date.now();
    leerInfo(p);
    ctx.cambio();
  });
  wc.on("media-paused", () => { p.reproduciendo = false; ctx.cambio(); });
  wc.on("audio-state-changed", (e) => { if (e.audible && !p.conSonido) { p.conSonido = true; leerInfo(p); ctx.cambio(); } });
  wc.on("did-start-navigation", (d) => {
    if (d.isMainFrame && !d.isSameDocument) { p.conSonido = false; p.reproduciendo = false; p.medioInfo = null; p.pipAuto = false; }
  });
  // YouTube y Spotify cambian de canción sin cambiar de página
  wc.on("page-title-updated", () => { if (p.conSonido) setTimeout(() => leerInfo(p), 400); });
}

function leerInfo(p) {
  const wc = p.vista?.webContents;
  if (!wc || wc.isDestroyed()) return;
  wc.executeJavaScriptInIsolatedWorld(MUNDO, [{
    code: `(() => { const m = navigator.mediaSession && navigator.mediaSession.metadata;
      return m ? { titulo: String(m.title || ""), artista: String(m.artist || "") } : null; })()`,
  }]).then((r) => {
    const info = r ? { titulo: r.titulo.slice(0, 200), artista: r.artista.slice(0, 200) } : null;
    if (JSON.stringify(info) !== JSON.stringify(p.medioInfo)) { p.medioInfo = info; ctx.cambio(); }
  }).catch(() => {});
}

// Lo que enseña el mini reproductor: lo que suena ahora o, si no, lo último que sonó
function estado() {
  const conMedio = ctx.lista().filter((p) => p.vista && p.conSonido);
  if (!conMedio.length) return null;
  const p = conMedio.sort((a, b) => (b.reproduciendo - a.reproduciendo) || (b.medioHora || 0) - (a.medioHora || 0))[0];
  let sitio = "";
  try { sitio = new URL(p.url).hostname.replace(/^www\./, ""); } catch { /* nada */ }
  return {
    id: p.id,
    titulo: p.medioInfo?.titulo || p.titulo,
    artista: p.medioInfo?.artista || sitio,
    reproduciendo: !!p.reproduciendo,
    volumen: p.volumen ?? 1,
    silenciada: !!p.silenciada,
    visible: ctx.visibles().includes(p),
  };
}

const marcos = (wc) => { try { return wc.mainFrame.framesInSubtree; } catch { return []; } };
const enviarMarcos = (p, canal, valor) => {
  const wc = p?.vista?.webContents;
  if (!wc || wc.isDestroyed()) return;
  for (const f of marcos(wc)) { try { f.send(canal, valor); } catch { /* marco que se está cerrando */ } }
};

function accion(p, que) {
  if (!p?.vista) return;
  const a = { alternar: p.reproduciendo ? "pause" : "play", siguiente: "nexttrack", anterior: "previoustrack" }[que];
  if (a) enviarMarcos(p, "mn-medios:accion", a);
}

function setVolumen(p, v) {
  if (!p) return;
  p.volumen = Math.min(1, Math.max(0, Number(v) || 0));
  enviarMarcos(p, "mn-medios:volumen", p.volumen);
  ctx.cambio(false);
}

// Submenú "Volumen" (menú de la pestaña y botón del reproductor)
function itemsVolumen(p) {
  return [
    ...VOLUMENES.map((v) => ({
      label: `${Math.round(v * 100)} %`, type: "radio", checked: Math.abs((p.volumen ?? 1) - v) < 0.001,
      click: () => setVolumen(p, v),
    })),
    { type: "separator" },
    { label: p.silenciada ? "Activar sonido" : "Silenciar", enabled: !!p.vista, click: () => ctx.silenciar(p.id) },
  ];
}
function menuVolumen(p, x, y) {
  if (!p) return;
  Menu.buildFromTemplate(itemsVolumen(p)).popup({ window: ctx.ventana, x: Math.round(x ?? 0), y: Math.round(y ?? 40) });
}

// Imagen en imagen automática: al irte de una pestaña con un vídeo sonando, sigue en una ventanita;
// al volver, vuelve a su sitio
const pipActivada = () => datos.obtenerAjustes().pipAuto ?? true;
function alCambiarPestana(anterior, nueva) {
  if (!pipActivada()) return;
  if (nueva?.pipAuto && nueva.vista) {
    nueva.pipAuto = false;
    nueva.vista.webContents.executeJavaScript("document.pictureInPictureElement && document.exitPictureInPicture()", true).catch(() => {});
  }
  if (!anterior?.vista || !anterior.reproduciendo || anterior === nueva || ctx.visibles().includes(anterior)) return;
  anterior.vista.webContents.executeJavaScript(`(async () => {
    if (document.pictureInPictureElement) return "ya";
    const v = [...document.querySelectorAll("video")].find((v) => !v.paused && !v.muted && v.readyState > 1 && v.videoWidth > 0 && !v.disablePictureInPicture);
    if (!v) return "no";
    await v.requestPictureInPicture();
    return "ok";
  })()`, true).then((r) => { if (r === "ok") anterior.pipAuto = true; }).catch(() => {});
}

module.exports = { registrarSesion, iniciar, vigilar, estado, accion, setVolumen, itemsVolumen, menuVolumen, alCambiarPestana };
