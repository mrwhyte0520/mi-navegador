// Actualizaciones automáticas: busca versiones nuevas en GitHub (Releases), las descarga
// en segundo plano y se instalan al cerrar el navegador (o al pulsar "Reiniciar").
const { app } = require("electron");

let autoUpdater = null;
let avisar = () => {};
let estado = { estado: "inactivo" }; // inactivo · buscando · al-dia · descargando · lista · error

function cambiar(nuevo) {
  estado = { ...nuevo, actual: app.getVersion() };
  avisar(estado);
}

function iniciar(fnAvisar) {
  avisar = fnAvisar;
  if (!app.isPackaged) return; // en desarrollo no hay nada que actualizar
  ({ autoUpdater } = require("electron-updater"));
  autoUpdater.autoDownload = true;
  autoUpdater.autoInstallOnAppQuit = true;
  autoUpdater.logger = null;

  autoUpdater.on("checking-for-update", () => cambiar({ estado: "buscando" }));
  autoUpdater.on("update-not-available", () => cambiar({ estado: "al-dia" }));
  autoUpdater.on("update-available", (i) => cambiar({ estado: "descargando", version: i.version, progreso: 0 }));
  autoUpdater.on("download-progress", (p) => cambiar({ ...estado, estado: "descargando", progreso: Math.round(p.percent) }));
  autoUpdater.on("update-downloaded", (i) => cambiar({ estado: "lista", version: i.version }));
  autoUpdater.on("error", (err) => cambiar({ estado: "error", detalle: String(err?.message || err).slice(0, 200) }));

  // Al poco de arrancar (para no frenar el inicio) y luego cada 4 horas
  setTimeout(buscar, 15 * 1000);
  setInterval(buscar, 4 * 60 * 60 * 1000);
}

function buscar() {
  if (!autoUpdater || estado.estado === "descargando" || estado.estado === "lista") return;
  autoUpdater.checkForUpdates().catch(() => {});
}

// Cierra, instala sin preguntar y vuelve a abrir el navegador
function instalar() {
  if (estado.estado === "lista") autoUpdater.quitAndInstall(true, true);
}

module.exports = {
  iniciar, buscar, instalar,
  estado: () => ({ ...estado, actual: app.getVersion(), disponible: !!autoUpdater }),
};
