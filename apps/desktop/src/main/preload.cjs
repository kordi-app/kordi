const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("kordi", {
  listProgress: () => ipcRenderer.invoke("progress:list"),
  saveProgress: (lesson, mode, results) => ipcRenderer.invoke("progress:save", lesson, mode, results),
});
