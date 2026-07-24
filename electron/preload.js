const { contextBridge, ipcRenderer } = require('electron')

// Expose minimal API surface to the renderer process
contextBridge.exposeInMainWorld('electronAPI', {
  platform: process.platform,
  backupDB: () => ipcRenderer.invoke('backup-db'),
})
