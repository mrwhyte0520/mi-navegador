// Bloqueador de anuncios y rastreadores (EasyList + EasyPrivacy, como uBlock Origin).
// La librería solo sabe activarse en UNA sesión; aquí se conecta a mano a cada una
// (normal y privada): los canales internos se registran una sola vez y los filtros
// de red y de página se activan o desactivan por sesión.
const { ipcMain } = require("electron");
const fs = require("fs/promises");
const path = require("path");
const { ElectronBlocker } = require("@ghostery/adblocker-electron");
const { PRELOAD_PATH } = require(path.join(path.dirname(require.resolve("@ghostery/adblocker-electron")), "preload_path.js"));
const datos = require("./datos");

const DIAS_CACHE = 3; // cada cuántos días se descargan listas nuevas
let bloqueador = null;
let activo = true;
let totalSesion = 0;
const sesiones = new Map(); // sesión → id del script de página (o null si está apagada)

// Sitios donde el usuario lo ha desactivado (por si una web no funciona con él)
const sitio = (url) => { try { return new URL(url).hostname.replace(/^www\./, ""); } catch { return ""; } };
const excepciones = () => new Set(datos.obtenerAjustes().bloqueoExcepciones || []);
const excluido = (url) => { const h = sitio(url); return !!h && excepciones().has(h); };
// La página a la que pertenece una petición: la propia dirección si es la página principal
const paginaDe = (d) => (d.resourceType === "mainFrame" ? d.url : d.webContents?.getURL?.() || d.referrer || "");

async function iniciar({ activo: inicial, alBloquear }) {
  activo = inicial;
  const cache = datos.ruta("adblock-engine.bin");
  let viejas = false;
  try {
    const { mtimeMs } = await fs.stat(cache);
    viejas = Date.now() - mtimeMs > DIAS_CACHE * 864e5;
  } catch { /* sin caché todavía: se descargan ahora */ }

  // Arranque rápido: si las listas están viejas se usan igualmente y se renuevan
  // en segundo plano (solo se espera a descargarlas la primera vez)
  bloqueador = await ElectronBlocker.fromPrebuiltAdsAndTracking(fetch, {
    path: cache,
    read: fs.readFile,
    write: fs.writeFile,
  });
  const escuchar = (b) => b.on("request-blocked", (req) => {
    totalSesion++;
    alBloquear(req.tabId);
  });
  escuchar(bloqueador);
  if (viejas) {
    setTimeout(async () => {
      try {
        const nuevo = await ElectronBlocker.fromPrebuiltAdsAndTracking(fetch);
        await fs.writeFile(cache, nuevo.serialize());
        escuchar(nuevo);
        bloqueador = nuevo; // las siguientes peticiones ya usan las listas nuevas
      } catch { /* sin conexión: se intentará en el próximo arranque */ }
    }, 20 * 1000);
  }

  // Canales para ocultar anuncios dentro de la página (una vez para todas las sesiones)
  ipcMain.handle("@ghostery/adblocker/inject-cosmetic-filters", (e, url, msg) =>
    activo && !excluido(e.sender.getURL()) ? bloqueador.onInjectCosmeticFilters(e, url, msg) : undefined);
  ipcMain.handle("@ghostery/adblocker/is-mutation-observer-enabled", (e) =>
    activo && !excluido(e.sender.getURL()) ? bloqueador.onIsMutationObserverEnabled(e) : false);

  aplicar();
}

function encender(ses) {
  const id = ses.registerPreloadScript({ type: "frame", filePath: PRELOAD_PATH });
  ses.webRequest.onHeadersReceived({ urls: ["<all_urls>"] }, (d, cb) =>
    excluido(paginaDe(d)) ? cb({}) : bloqueador.onHeadersReceived(d, cb));
  ses.webRequest.onBeforeRequest({ urls: ["<all_urls>"] }, (d, cb) =>
    excluido(paginaDe(d)) ? cb({}) : bloqueador.onBeforeRequest(d, cb));
  sesiones.set(ses, id);
}

function apagar(ses) {
  ses.webRequest.onHeadersReceived(null);
  ses.webRequest.onBeforeRequest(null);
  const id = sesiones.get(ses);
  if (id) ses.unregisterPreloadScript(id);
  sesiones.set(ses, null);
}

function registrarSesion(ses) {
  if (!sesiones.has(ses)) sesiones.set(ses, null);
  aplicar();
}

function aplicar() {
  if (!bloqueador) return;
  for (const [ses, id] of sesiones) {
    if (activo && !id) encender(ses);
    if (!activo && id) apagar(ses);
  }
}

function setActivo(valor) {
  activo = valor;
  aplicar();
}

// Activa o desactiva el bloqueador en un sitio concreto; devuelve si queda bloqueando
function alternarSitio(url) {
  const h = sitio(url);
  if (!h) return true;
  const aj = datos.obtenerAjustes();
  const lista = new Set(aj.bloqueoExcepciones || []);
  if (lista.has(h)) lista.delete(h); else lista.add(h);
  aj.bloqueoExcepciones = [...lista].sort();
  datos.guardarAjustes();
  return !lista.has(h);
}

module.exports = {
  iniciar, registrarSesion, setActivo, alternarSitio,
  excluido, sitio,
  excepciones: () => [...excepciones()],
  estaActivo: () => activo,
  listo: () => !!bloqueador,
  total: () => totalSesion,
};
