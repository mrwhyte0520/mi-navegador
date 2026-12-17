// Capturas de pantalla: lo que se ve, la página completa, o recortar una zona y marcarla
// (flechas, recuadros, lápiz y texto) en un editor que se abre encima de la página.
const { app, WebContentsView, clipboard, ClipboardItem, shell, ipcMain, nativeImage } = require("electron");
const path = require("path");
const fs = require("fs");

const PAGINAS = path.join(__dirname, "..", "paginas");
const ALTO_MAX = 16000; // px: más alto, la imagen sería enorme (y Chromium no la puede hacer)

let ctx = null;      // { ventana, enviar, colorFondo }
let ultima = null;   // ruta de la última captura guardada
let editor = null;   // { vista, png, escala }

function iniciar(opciones) {
  ctx = opciones;
  const esEditor = (e) => editor && e.sender === editor.vista.webContents;
  ipcMain.handle("mn-editor:datos", (e) => (esEditor(e)
    ? { imagen: "data:image/png;base64," + editor.png.toString("base64"), escala: editor.escala }
    : null));
  ipcMain.handle("mn-editor:terminar", async (e, r) => {
    if (!esEditor(e)) return;
    cerrarEditor();
    if (!r?.png || typeof r.png !== "string") return;
    const png = Buffer.from(r.png.replace(/^data:image\/png;base64,/, ""), "base64");
    if (nativeImage.createFromBuffer(png).isEmpty()) return;
    await guardar(png, { guardarArchivo: r.que !== "copiar" });
  });
}

// Copia al portapapeles y (normalmente) guarda en Descargas
async function guardar(png, { guardarArchivo = true } = {}) {
  // Portapapeles (API nueva de Electron: asíncrona, como la de las webs)
  clipboard.write([new ClipboardItem({ "image/png": new Blob([png], { type: "image/png" }) })]).catch(() => {});
  if (!guardarArchivo) { ctx.enviar("captura", { nombre: null }); return; }
  const f = new Date();
  const dos = (n) => String(n).padStart(2, "0");
  const nombre = `Captura ${f.getFullYear()}-${dos(f.getMonth() + 1)}-${dos(f.getDate())} ${dos(f.getHours())}.${dos(f.getMinutes())}.${dos(f.getSeconds())}.png`;
  ultima = path.join(app.getPath("downloads"), nombre);
  await fs.promises.writeFile(ultima, png);
  ctx.enviar("captura", { nombre });
}

// Lo que se ve de la página
async function visible(wc) {
  if (!wc) return;
  await guardar((await wc.capturePage()).toPNG());
}

// Toda la página, también lo que queda por debajo (con el protocolo de las DevTools)
async function completa(wc) {
  if (!wc) return;
  const dbg = wc.debugger;
  let propio = false;
  try {
    if (!dbg.isAttached()) { dbg.attach("1.3"); propio = true; }
    const m = await dbg.sendCommand("Page.getLayoutMetrics");
    const t = m.cssContentSize || m.contentSize;
    const v = m.cssLayoutViewport || m.layoutViewport;
    const width = Math.max(1, Math.ceil(v?.clientWidth || t.width));
    const height = Math.max(1, Math.min(Math.ceil(t.height), ALTO_MAX));
    const r = await dbg.sendCommand("Page.captureScreenshot", {
      format: "png", captureBeyondViewport: true, clip: { x: 0, y: 0, width, height, scale: 1 },
    });
    await guardar(Buffer.from(r.data, "base64"));
    if (t.height > ALTO_MAX) ctx.enviar("aviso", "La página es muy larga: se ha capturado solo el principio.");
  } catch {
    ctx.enviar("aviso", "No se pudo capturar la página completa; se ha guardado la parte visible.");
    await visible(wc).catch(() => {});
  } finally {
    if (propio) { try { dbg.detach(); } catch { /* ya suelto */ } }
  }
}

// Editor: se abre encima de la página, con la captura de lo que se ve
async function recortar(vistaPagina) {
  const wc = vistaPagina?.webContents;
  if (!wc || editor) return;
  const img = await wc.capturePage();
  const limites = vistaPagina.getBounds();
  const vista = new WebContentsView({
    webPreferences: {
      preload: path.join(PAGINAS, "preload-editor.js"),
      sandbox: true, contextIsolation: true, nodeIntegration: false, spellcheck: false,
    },
  });
  vista.setBackgroundColor("#000000");
  editor = { vista, png: img.toPNG(), escala: img.getSize().width / Math.max(1, limites.width) };
  ctx.ventana.contentView.addChildView(vista);
  vista.setBounds(limites);
  const ewc = vista.webContents;
  ewc.setWindowOpenHandler(() => ({ action: "deny" }));
  ewc.on("will-navigate", (e) => e.preventDefault());
  ewc.once("did-finish-load", () => ewc.focus());
  ewc.loadFile(path.join(PAGINAS, "editor-captura.html")).catch(() => cerrarEditor());
}

function cerrarEditor() {
  if (!editor) return;
  const { vista } = editor;
  editor = null;
  try { ctx.ventana.contentView.removeChildView(vista); } catch { /* ya quitada */ }
  if (!vista.webContents.isDestroyed()) vista.webContents.close();
}

function abrir(que) {
  if (!ultima || !fs.existsSync(ultima)) return;
  if (que === "carpeta") shell.showItemInFolder(ultima);
  else shell.openPath(ultima);
}

module.exports = { iniciar, visible, completa, recortar, cerrarEditor, abrir, editorAbierto: () => !!editor };
