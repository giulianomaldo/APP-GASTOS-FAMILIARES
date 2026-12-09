const { app, BrowserWindow, shell, dialog, ipcMain } = require('electron')
const fs   = require('fs')
const path = require('path')

const isDev = process.env.NODE_ENV === 'development'

let mainWindow
let serverStarted = false

// ─── IPC: Backup de base de datos ───────────────────────────────────────────
ipcMain.handle('backup-db', async () => {
  const dbPath = path.join(app.getPath('userData'), 'gastos_familiares.json')
  if (!fs.existsSync(dbPath)) {
    return { success: false, message: 'No se encontró la base de datos de gastos.' }
  }

  const fecha = new Date().toISOString().slice(0, 10)
  const { canceled, filePath } = await dialog.showSaveDialog(mainWindow, {
    title: 'Guardar copia de seguridad',
    defaultPath: `backup_gastos_${fecha}.json`,
    filters: [{ name: 'Base de datos JSON', extensions: ['json'] }],
  })

  if (canceled || !filePath) return { success: false, message: 'Cancelado' }

  try {
    fs.copyFileSync(dbPath, filePath)
    return { success: true, filePath }
  } catch (err) {
    return { success: false, message: err.message }
  }
})

function startServer() {
  if (serverStarted) return
  try {
    require('../server/index')
    serverStarted = true
    console.log('[Main] Express server started.')
  } catch (err) {
    console.error('[Main] Failed to start server:', err)
    dialog.showErrorBox('Error al iniciar', `No se pudo iniciar el servidor interno:\n${err.message}`)
    app.quit()
  }
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1100,
    height: 700,
    minWidth: 860,
    minHeight: 560,
    title: 'Gastos Familiares',
    backgroundColor: '#0f172a',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
    show: false,
  })

  mainWindow.once('ready-to-show', () => {
    mainWindow.show()
  })

  if (isDev) {
    mainWindow.loadURL('http://localhost:5173')
  } else {
    mainWindow.loadFile(path.join(__dirname, '../dist/index.html'))
  }

  // Open external links in default browser
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url)
    return { action: 'deny' }
  })

  mainWindow.on('closed', () => {
    mainWindow = null
  })
}

app.whenReady().then(() => {
  startServer()
  createWindow()

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})
