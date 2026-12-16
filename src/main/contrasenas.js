// Gestor de contraseñas.
// · Se guardan cifradas con el sistema (en Windows, DPAPI: solo tu usuario puede descifrarlas).
// · Solo se rellenan cuando haces clic en el campo y eliges la cuenta (nunca solas al cargar,
//   para que una web no pueda leerlas con formularios ocultos).
// · Cada contraseña solo se entrega a la web exacta (origen) donde se guardó.
// · En pestañas privadas no se guarda ni se rellena nada.
const { ipcMain, safeStorage, Menu, clipboard } = require("electron");
const path = require("path");
const crypto = require("crypto");
const datos = require("./datos");

const ARCHIVO = "contrasenas.json";
const PRELOAD = path.join(__dirname, "..", "paginas", "preload-contrasenas.js");
const CADUCA_MS = 2 * 60 * 1000; // una propuesta de guardar dura 2 minutos

let lista = [];        // { id, origen, usuario, cifrada (base64), creada, usada }
let nunca = new Set(); // orígenes donde no quieres guardar
let ctx = null;        // { ventana, porWebContents, enviar, abrirGestor }
const pendientes = new Map(); // pestañaId → { origen, usuario, contrasena, actualizar, hora, listo }
const usuarios = new Map();   // webContents.id → { origen, usuario } (inicios de sesión en dos pasos)

const sitio = (origen) => { try { return new URL(origen).hostname.replace(/^www\./, ""); } catch { return origen; } };
// La misma web con y sin "www." cuenta como una
const mismoSitio = (a, b) => {
  try {
    const x = new URL(a), y = new URL(b);
    return x.protocol === y.protocol && x.hostname.replace(/^www\./, "") === y.hostname.replace(/^www\./, "");
  } catch { return false; }
};
const origenValido = (o) => /^https?:\/\/[^/\s]+$/.test(o || "");

function cargar() {
  const d = datos.leerJSON(ARCHIVO, {});
  lista = Array.isArray(d.lista) ? d.lista : [];
  nunca = new Set(d.nunca || []);
}
const guardar = () => datos.guardarJSON(ARCHIVO, () => ({ lista, nunca: [...nunca] }), 300);

async function cifrar(texto) { return (await safeStorage.encryptStringAsync(texto)).toString("base64"); }
async function descifrar(b64) { return (await safeStorage.decryptStringAsync(Buffer.from(b64, "base64"))).result; }

// =====================================================
//  CONEXIÓN CON LAS PÁGINAS
// =====================================================
function iniciar(opciones) {
  ctx = opciones;
  cargar();

  // La página escribió un usuario (sirve para los inicios de sesión en dos pasos)
  ipcMain.on("mn-pw:usuario", (e, usuario) => {
    const origen = e.senderFrame?.origin;
    if (!origenValido(origen) || typeof usuario !== "string") return;
    usuarios.set(e.sender.id, { origen, usuario: usuario.slice(0, 200) });
  });

  // Se envió un formulario con contraseña: proponer guardarla
  ipcMain.on("mn-pw:enviado", (e, d) => {
    const origen = e.senderFrame?.origin;
    const p = ctx.porWebContents(e.sender);
    if (!origenValido(origen) || !p || p.privada || nunca.has(origen)) return;
    const contrasena = String(d?.contrasena || "").slice(0, 500);
    if (!contrasena) return;
    let usuario = String(d?.usuario || "").slice(0, 200);
    const reciente = usuarios.get(e.sender.id);
    if (!usuario && reciente && mismoSitio(reciente.origen, origen)) usuario = reciente.usuario;
    const existente = lista.find((x) => mismoSitio(x.origen, origen) && x.usuario === usuario);
    pendientes.set(p.id, { origen, usuario, contrasena, existente: existente?.id, hora: Date.now(), listo: false });
    // Se pregunta cuando el inicio de sesión parece haber funcionado: la página cambia
    // o el campo de contraseña desaparece
    const wc = e.sender;
    const exito = () => confirmarExito(p.id);
    wc.once("did-navigate", exito);
    wc.once("did-navigate-in-page", exito);
  });
  ipcMain.on("mn-pw:exito", (e) => {
    const p = ctx.porWebContents(e.sender);
    if (p) confirmarExito(p.id);
  });

  // Clic en un campo de inicio de sesión: ofrecer las cuentas guardadas de esa web
  ipcMain.handle("mn-pw:pedir", async (e, r) => {
    const origen = e.senderFrame?.origin;
    const p = ctx.porWebContents(e.sender);
    if (!origenValido(origen) || !p || p.privada) return null;
    const cuentas = lista.filter((x) => mismoSitio(x.origen, origen));
    if (!cuentas.length) return null;
    const elegida = await elegirCuenta(cuentas, p, e.senderFrame === e.sender.mainFrame ? r : null);
    if (!elegida) return null;
    elegida.usada = Date.now();
    guardar();
    return { usuario: elegida.usuario, contrasena: await descifrar(elegida.cifrada) };
  });
}

function registrarSesion(ses) {
  ses.registerPreloadScript({ type: "frame", filePath: PRELOAD });
}

async function confirmarExito(pestanaId) {
  const pend = pendientes.get(pestanaId);
  if (!pend || pend.listo || Date.now() - pend.hora > CADUCA_MS) return;
  // ¿Ya estaba guardada tal cual? Entonces no hay nada que preguntar
  if (pend.existente) {
    const x = lista.find((c) => c.id === pend.existente);
    if (x && (await descifrar(x.cifrada)) === pend.contrasena) { pendientes.delete(pestanaId); return; }
  }
  pend.listo = true;
  avisarUI();
}

// Menú con las cuentas, justo debajo del campo (o donde esté el ratón si es un marco interior)
function elegirCuenta(cuentas, p, r) {
  return new Promise((resolver) => {
    let hecho = false;
    const fin = (v) => { if (!hecho) { hecho = true; resolver(v); } };
    const items = cuentas
      .sort((a, b) => (b.usada || 0) - (a.usada || 0))
      .map((c) => ({ label: `${(c.usuario || "(sin usuario)").replace(/&/g, "&&")}  ·  ••••••••`, click: () => fin(c) }));
    items.push({ type: "separator" }, { label: "Gestionar contraseñas…", click: () => { fin(null); ctx.abrirGestor(); } });
    const opciones = { window: ctx.ventana, callback: () => setTimeout(() => fin(null), 100) };
    if (r && p.vista) {
      const b = p.vista.getBounds();
      opciones.x = Math.round(b.x + Math.max(0, r.x));
      opciones.y = Math.round(b.y + Math.max(0, r.y) + 2);
    }
    Menu.buildFromTemplate(items).popup(opciones);
  });
}

// =====================================================
//  RESPUESTAS DE LA INTERFAZ
// =====================================================
function avisarUI() {
  const ahora = Date.now();
  const visibles = [];
  for (const [pestanaId, x] of pendientes) {
    if (ahora - x.hora > CADUCA_MS * 3) { pendientes.delete(pestanaId); continue; }
    if (x.listo) visibles.push({ pestanaId, sitio: sitio(x.origen), usuario: x.usuario, actualizar: !!x.existente });
  }
  ctx.enviar("contrasena", visibles);
}

async function responder({ pestanaId, que }) {
  const pend = pendientes.get(pestanaId);
  pendientes.delete(pestanaId);
  if (pend && que === "guardar") {
    const cifrada = await cifrar(pend.contrasena);
    const x = pend.existente && lista.find((c) => c.id === pend.existente);
    if (x) { x.cifrada = cifrada; x.usada = Date.now(); }
    else lista.push({ id: crypto.randomUUID(), origen: pend.origen, usuario: pend.usuario, cifrada, creada: Date.now(), usada: Date.now() });
    guardar();
  } else if (pend && que === "nunca") {
    nunca.add(pend.origen);
    guardar();
  }
  avisarUI();
}

const gestion = () => ({
  cuentas: lista
    .map((c) => ({ id: c.id, sitio: sitio(c.origen), origen: c.origen, usuario: c.usuario }))
    .sort((a, b) => a.sitio.localeCompare(b.sitio)),
  nunca: [...nunca].map((o) => ({ origen: o, sitio: sitio(o) })),
});

async function copiar(id) {
  const c = lista.find((x) => x.id === id);
  if (!c) return false;
  await clipboard.writeText(await descifrar(c.cifrada));
  return true;
}
function borrar(id) { lista = lista.filter((x) => x.id !== id); guardar(); }
function quitarNunca(origen) { nunca.delete(origen); guardar(); }
function olvidarPestana(id) { if (pendientes.delete(id)) avisarUI(); }

module.exports = { iniciar, registrarSesion, responder, gestion, copiar, borrar, quitarNunca, olvidarPestana, pendientesUI: avisarUI };
