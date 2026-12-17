// Puente del editor de capturas: solo puede pedir la imagen y devolver el resultado.
const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("editor", {
  datos: () => ipcRenderer.invoke("mn-editor:datos"),
  terminar: (r) => ipcRenderer.invoke("mn-editor:terminar", r ?? null),
});
