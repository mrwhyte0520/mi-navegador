// Puente de la capa de sugerencias: solo recibe la lista y avisa de la fila pulsada.
const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("sug", {
  alRecibir: (fn) => ipcRenderer.on("lista", (_e, d) => fn(d)),
  elegir: (i) => ipcRenderer.send("sugerencia-elegir", i),
  quitar: () => ipcRenderer.send("sugerencia-quitar"),
});
