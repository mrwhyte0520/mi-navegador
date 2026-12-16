// Archivos de datos del usuario (en %APPDATA%\mi-navegador) y configuración.
const { app } = require("electron");
const fs = require("fs");
const path = require("path");

const ruta = (nombre) => path.join(app.getPath("userData"), nombre);

function leerJSON(nombre, defecto) {
  try { return JSON.parse(fs.readFileSync(ruta(nombre), "utf8")); } catch { return defecto; }
}

// Escritura atómica (archivo temporal + renombrar): nunca queda un JSON a medias
function guardarJSONYa(nombre, datos) {
  try {
    fs.mkdirSync(app.getPath("userData"), { recursive: true });
    const tmp = ruta(nombre + ".tmp");
    fs.writeFileSync(tmp, JSON.stringify(datos, null, 2));
    fs.renameSync(tmp, ruta(nombre));
  } catch (err) {
    console.error("No se pudo guardar", nombre, err.message);
  }
}

// Escritura agrupada: muchas llamadas seguidas = una sola escritura
const pendientes = new Map();
function guardarJSON(nombre, datosOFuncion, espera = 800) {
  clearTimeout(pendientes.get(nombre)?.t);
  const t = setTimeout(() => {
    pendientes.delete(nombre);
    guardarJSONYa(nombre, typeof datosOFuncion === "function" ? datosOFuncion() : datosOFuncion);
  }, espera);
  pendientes.set(nombre, { t, datosOFuncion });
}
function guardarPendientes() {
  for (const [nombre, { t, datosOFuncion }] of pendientes) {
    clearTimeout(t);
    guardarJSONYa(nombre, typeof datosOFuncion === "function" ? datosOFuncion() : datosOFuncion);
  }
  pendientes.clear();
}

// ---- Temas ----
const PALETAS = {
  claro: { fondo: "#e9ebef", superficie: "#ffffff", pagina: "#ffffff", texto: "#1f2328", acento: "#5b5bd6" },
  oscuro: { fondo: "#202124", superficie: "#35363a", pagina: "#1b1c20", texto: "#e8e9ec", acento: "#9d8cff" },
};
// Colores finales: los del tema + los que el usuario haya puesto en config.js
function colores(config, tema) {
  return { ...PALETAS[tema === "oscuro" ? "oscuro" : "claro"], ...(config.colores || {}) };
}

// ---- Configuración: config.js del programa + copia del usuario (opcional) ----
const CONFIG_BASE = path.join(__dirname, "..", "..", "config.js");
const configUsuario = () => ruta("config.js");

function cargarConfig() {
  const base = require(CONFIG_BASE);
  const archivo = configUsuario();
  if (!fs.existsSync(archivo)) return base;
  try {
    delete require.cache[require.resolve(archivo)];
    const usuario = require(archivo);
    return { ...base, ...usuario, colores: { ...base.colores, ...(usuario.colores || {}) } };
  } catch (err) {
    console.error("Error en tu config.js, se usa la de serie:", err.message);
    return base;
  }
}

// Crea la copia editable si no existe y devuelve su ruta
function prepararConfigUsuario() {
  const archivo = configUsuario();
  if (!fs.existsSync(archivo)) {
    fs.mkdirSync(path.dirname(archivo), { recursive: true });
    fs.copyFileSync(CONFIG_BASE, archivo);
  }
  return archivo;
}

// ---- Ajustes (preferencias que se cambian desde la interfaz) ----
let ajustes = null;
function obtenerAjustes() {
  if (!ajustes) ajustes = leerJSON("ajustes.json", {});
  return ajustes;
}
function guardarAjustes() {
  guardarJSON("ajustes.json", () => ajustes, 200);
}

module.exports = {
  ruta, leerJSON, guardarJSON, guardarJSONYa, guardarPendientes,
  cargarConfig, prepararConfigUsuario, obtenerAjustes, guardarAjustes, colores,
};
