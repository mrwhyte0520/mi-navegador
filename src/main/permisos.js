// Permisos de las webs (cámara, micrófono, ubicación, notificaciones…).
// Antes Electron los concedía todos sin preguntar; ahora se pregunta y se recuerda.
const datos = require("./datos");

// Inofensivos: se conceden sin preguntar
const PERMITIDOS = new Set(["fullscreen", "clipboard-sanitized-write", "pointerLock", "keyboardLock"]);

// Se pregunta al usuario. El texto completa: "<web> quiere …"
const PREGUNTAR = {
  media: "usar tu cámara o micrófono",
  geolocation: "conocer tu ubicación",
  notifications: "enviarte notificaciones",
  "clipboard-read": "leer tu portapapeles",
  "display-capture": "ver tu pantalla",
  openExternal: "abrir otra aplicación",
  midi: "usar tus dispositivos MIDI",
  midiSysex: "controlar tus dispositivos MIDI",
  "idle-detection": "saber cuándo usas el equipo",
  "window-management": "gestionar tus ventanas y pantallas",
  "storage-access": "usar sus cookies en otras webs",
  "top-level-storage-access": "usar sus cookies en otras webs",
  "speaker-selection": "elegir tus altavoces",
};
// Todo lo demás (USB, HID, puerto serie…) se deniega.

const pendientes = new Map(); // id → { id, pestanaId, origen, clave, texto, callback }
let siguienteId = 1;
let notificar = () => {};
let buscarPestana = () => null; // webContents → pestaña { id, privada }

const origenDe = (url) => { try { return new URL(url).origin; } catch { return url || "?"; } };

// Clave con la que se recuerda la decisión ("media" se separa en cámara/micrófono)
function claves(permiso, detalles) {
  if (permiso === "media") {
    const tipos = detalles.mediaTypes?.length ? detalles.mediaTypes : ["video", "audio"];
    return tipos.map((t) => (t === "video" ? "camara" : "microfono"));
  }
  return [permiso];
}
function textoDe(permiso, detalles) {
  if (permiso === "media") {
    const t = detalles.mediaTypes || [];
    if (t.includes("video") && t.includes("audio")) return "usar tu cámara y tu micrófono";
    if (t.includes("video")) return "usar tu cámara";
    if (t.includes("audio")) return "usar tu micrófono";
  }
  if (permiso === "openExternal" && detalles.externalURL) {
    return `abrir otra aplicación (${detalles.externalURL.split(":")[0]}:)`;
  }
  return PREGUNTAR[permiso];
}

const guardados = () => (datos.obtenerAjustes().permisos ??= {});
function decisionGuardada(origen, lista) {
  const g = guardados()[origen] || {};
  if (lista.every((c) => g[c] === true)) return true;
  if (lista.some((c) => g[c] === false)) return false;
  return undefined;
}

function registrarSesion(ses, privada) {
  ses.setPermissionRequestHandler((wc, permiso, callback, detalles) => {
    if (PERMITIDOS.has(permiso)) return callback(true);
    if (!PREGUNTAR[permiso]) return callback(false);
    const p = buscarPestana(wc);
    if (!p) return callback(false); // ventanas emergentes, etc.

    const origen = origenDe(detalles.requestingUrl || wc.getURL());
    const lista = claves(permiso, detalles);
    if (!privada) {
      const d = decisionGuardada(origen, lista);
      if (d !== undefined) return callback(d);
    }
    const id = siguienteId++;
    pendientes.set(id, { id, pestanaId: p.id, origen, claves: lista, privada, texto: textoDe(permiso, detalles), callback });
    notificar();
  });

  ses.setPermissionCheckHandler((wc, permiso, origenSolicitante, detalles) => {
    if (PERMITIDOS.has(permiso)) return true;
    if (privada || !PREGUNTAR[permiso]) return false;
    const lista = permiso === "media" ? claves(permiso, { mediaTypes: detalles?.mediaType ? [detalles.mediaType] : [] }) : [permiso];
    return decisionGuardada(origenDe(origenSolicitante), lista) === true;
  });
}

function responder(id, permitir, recordar) {
  const p = pendientes.get(id);
  if (!p) return;
  pendientes.delete(id);
  if (recordar && !p.privada) {
    const g = (guardados()[p.origen] ??= {});
    for (const c of p.claves) g[c] = permitir;
    datos.guardarAjustes();
  }
  p.callback(permitir);
  notificar();
}

// Al cerrar o cambiar de página, sus peticiones pendientes se deniegan
function cancelarDePestana(pestanaId) {
  let hubo = false;
  for (const p of pendientes.values()) {
    if (p.pestanaId === pestanaId) { p.callback(false); pendientes.delete(p.id); hubo = true; }
  }
  if (hubo) notificar();
}

const NOMBRES = {
  camara: "Cámara", microfono: "Micrófono", geolocation: "Ubicación", notifications: "Notificaciones",
  "clipboard-read": "Portapapeles", "display-capture": "Pantalla", openExternal: "Abrir aplicaciones",
  midi: "MIDI", midiSysex: "MIDI (control)", "idle-detection": "Detección de inactividad",
  "window-management": "Ventanas", "storage-access": "Cookies", "top-level-storage-access": "Cookies",
  "speaker-selection": "Altavoces",
};
function listaGuardados() {
  const r = [];
  for (const [origen, permisos] of Object.entries(guardados())) {
    for (const [clave, permitido] of Object.entries(permisos)) {
      r.push({ origen, clave, nombre: NOMBRES[clave] || clave, permitido });
    }
  }
  return r;
}
function olvidar(origen, clave) {
  const g = guardados();
  if (g[origen]) {
    delete g[origen][clave];
    if (!Object.keys(g[origen]).length) delete g[origen];
    datos.guardarAjustes();
  }
}

module.exports = {
  registrarSesion, responder, cancelarDePestana, listaGuardados, olvidar,
  pendientes: () => [...pendientes.values()].map(({ callback, ...r }) => r),
  onCambio: (fn) => (notificar = fn),
  setBuscarPestana: (fn) => (buscarPestana = fn),
};
