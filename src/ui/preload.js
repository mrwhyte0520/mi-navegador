// Puente seguro entre la interfaz y el proceso principal.
// La interfaz solo puede pedir acciones concretas y escuchar estos canales.
const { contextBridge, ipcRenderer } = require("electron");

const CANALES = [
  "estado", "favicon", "enfocar-direccion", "abrir-buscar", "abrir-panel", "tema",
  "buscar-resultado", "descargas", "descarga-terminada", "permisos", "vpn", "marcadores", "aviso", "actualizacion", "captura", "soltar-direccion", "contrasena",
];

contextBridge.exposeInMainWorld("api", {
  hacer: (tipo, datos) => ipcRenderer.invoke("ui", { tipo, datos }),
  on: (canal, fn) => {
    if (CANALES.includes(canal)) ipcRenderer.on(canal, (_e, d) => fn(d));
  },
});
