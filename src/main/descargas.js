// Descargas: se guardan directamente en la carpeta Descargas y se sigue su progreso.
const { app, shell } = require("electron");
const fs = require("fs");
const path = require("path");

const lista = []; // { id, nombre, ruta, recibido, total, estado, velocidad, item }
let siguienteId = 1;
let notificar = () => {};
let alTerminar = () => {};
let programado = null;

function avisar() {
  // Agrupa avisos: como mucho ~4 por segundo
  if (programado) return;
  programado = setTimeout(() => { programado = null; notificar(serializar()); }, 250);
}

// "archivo.zip" → "archivo (1).zip" si ya existe (o se está descargando)
function rutaLibre(carpeta, nombre) {
  const ext = path.extname(nombre);
  const base = path.basename(nombre, ext);
  let ruta = path.join(carpeta, nombre);
  for (let n = 1; fs.existsSync(ruta) || lista.some((d) => d.ruta === ruta && d.estado === "descargando"); n++) {
    ruta = path.join(carpeta, `${base} (${n})${ext}`);
  }
  return ruta;
}

function registrarSesion(ses) {
  ses.on("will-download", (_e, item) => {
    const nombre = item.getFilename().replace(/[<>:"/\\|?*]/g, "_") || "descarga";
    const ruta = rutaLibre(app.getPath("downloads"), nombre);
    item.setSavePath(ruta);

    const d = {
      id: siguienteId++, nombre: path.basename(ruta), ruta, item,
      recibido: 0, total: item.getTotalBytes(), estado: "descargando", velocidad: 0,
      _ultimo: { t: Date.now(), bytes: 0 },
    };
    lista.unshift(d);

    item.on("updated", (_ev, estado) => {
      const ahora = Date.now();
      d.recibido = item.getReceivedBytes();
      d.total = item.getTotalBytes();
      const dt = (ahora - d._ultimo.t) / 1000;
      if (dt >= 0.5) {
        d.velocidad = Math.max(0, (d.recibido - d._ultimo.bytes) / dt);
        d._ultimo = { t: ahora, bytes: d.recibido };
      }
      d.estado = estado === "interrupted" ? "interrumpida" : item.isPaused() ? "pausada" : "descargando";
      avisar();
    });
    item.once("done", (_ev, estado) => {
      d.recibido = item.getReceivedBytes();
      d.estado = { completed: "completada", cancelled: "cancelada" }[estado] || "interrumpida";
      d.velocidad = 0;
      d.item = null;
      avisar();
      alTerminar(serializarUna(d));
    });
    avisar();
  });
}

const serializarUna = ({ item, _ultimo, ...resto }) => resto;
const serializar = () => lista.map(serializarUna);
const buscar = (id) => lista.find((d) => d.id === id);

function accion(id, que) {
  const d = buscar(id);
  if (!d) return;
  if (que === "abrir" && d.estado === "completada") shell.openPath(d.ruta);
  if (que === "carpeta") fs.existsSync(d.ruta) ? shell.showItemInFolder(d.ruta) : shell.openPath(path.dirname(d.ruta));
  if (que === "pausar") d.item?.pause();
  if (que === "reanudar" && d.item?.canResume()) d.item.resume();
  if (que === "cancelar") d.item?.cancel();
  if (que === "quitar" && !d.item) lista.splice(lista.indexOf(d), 1);
  avisar();
}

function limpiar() {
  for (let i = lista.length - 1; i >= 0; i--) if (!lista[i].item) lista.splice(i, 1);
  avisar();
}

module.exports = {
  registrarSesion, accion, limpiar, lista: serializar,
  onCambio: (fn) => (notificar = fn),
  onTerminada: (fn) => (alTerminar = fn),
  activas: () => lista.filter((d) => d.item).length,
};
