const { app, BrowserWindow, shell, dialog, ipcMain, Tray, Menu, nativeImage, Notification } = require('electron')
const fs   = require('fs')
const path = require('path')
const Bonjour = require('bonjour-service')

const isDev = process.env.NODE_ENV === 'development'
const startHidden = process.argv.includes('--hidden')

let mainWindow
let serverStarted = false
let serverInstance = null
let tray = null
let isQuitting = false
let trayNotificationShown = false
let bonjour = null
let bonjourService = null

const gotTheLock = app.requestSingleInstanceLock()

if (!gotTheLock) {
  app.quit()
} else {
  app.on('second-instance', () => {
    if (!mainWindow) {
      createWindow()
    } else {
      if (mainWindow.isMinimized()) mainWindow.restore()
      mainWindow.show()
      mainWindow.focus()
    }
  })
}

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
    const serverModule = require('../server/index')
    serverInstance = serverModule.server || null
    serverStarted = true
    console.log('[Main] Express server started.')
  } catch (err) {
    console.error('[Main] Failed to start server:', err)
    dialog.showErrorBox('Error al iniciar', `No se pudo iniciar el servidor interno:\n${err.message}`)
    app.quit()
  }
}

function createTrayIcon() {
  const candidates = [
    path.join(app.getAppPath(), 'build', 'icon.ico'),
    path.join(app.getAppPath(), 'build', 'icon.png'),
    path.join(process.resourcesPath || app.getAppPath(), 'icon.ico'),
    path.join(process.resourcesPath || app.getAppPath(), 'icon.png'),
  ]

  for (const candidate of candidates) {
    if (!fs.existsSync(candidate)) continue
    const icon = nativeImage.createFromPath(candidate)
    if (!icon.isEmpty()) return icon
  }

  const svg = [
    '<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 32 32">',
    '<rect width="32" height="32" rx="8" fill="#79a9f7"/>',
    '<circle cx="16" cy="16" r="9" fill="#102036"/>',
    '<path d="M11 16h10M16 11v10" stroke="#79a9f7" stroke-width="3" stroke-linecap="round"/>',
    '</svg>',
  ].join('')
  return nativeImage.createFromDataURL(
    `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`
  )
}

function showMainWindow() {
  if (!mainWindow) {
    createWindow()
    return
  }
  if (mainWindow.isMinimized()) mainWindow.restore()
  mainWindow.show()
  mainWindow.focus()
}

function closeServerAndQuit() {
  if (isQuitting) return
  isQuitting = true

  if (bonjourService) {
    try { bonjourService.stop() } catch {}
  }
  if (bonjour) {
    try { bonjour.destroy() } catch {}
  }

  const finishQuit = () => app.quit()
  if (serverInstance && typeof serverInstance.close === 'function') {
    serverInstance.close(() => finishQuit())
  } else {
    finishQuit()
  }

  setTimeout(finishQuit, 1500)
}

function autoStartPreferencePath() {
  return path.join(app.getPath('userData'), 'startup-preference.json')
}

function readAutoStartPreference() {
  const preferencePath = autoStartPreferencePath()
  try {
    const preference = JSON.parse(fs.readFileSync(preferencePath, 'utf8'))
    return typeof preference.enabled === 'boolean' ? preference.enabled : null
  } catch (err) {
    if (err.code !== 'ENOENT') {
      console.warn('[Main] No se pudo leer la preferencia de inicio automático:', err.message)
    }
    return null
  }
}

function saveAutoStartPreference(enabled) {
  const preferencePath = autoStartPreferencePath()
  const temporaryPath = `${preferencePath}.${process.pid}.tmp`
  fs.mkdirSync(path.dirname(preferencePath), { recursive: true })
  fs.writeFileSync(temporaryPath, JSON.stringify({ enabled }), 'utf8')
  fs.renameSync(temporaryPath, preferencePath)
}

function setAutoStart(enabled) {
  app.setLoginItemSettings({
    openAtLogin: enabled,
    openAsHidden: enabled,
    path: process.execPath,
    args: ['--hidden'],
  })
  saveAutoStartPreference(enabled)
}

function configureDefaultAutoStart() {
  if (!app.isPackaged || process.platform !== 'win32') return

  const preference = readAutoStartPreference()
  const enabled = preference === null ? true : preference
  try {
    app.setLoginItemSettings({
      openAtLogin: enabled,
      openAsHidden: enabled,
      path: process.execPath,
      args: ['--hidden'],
    })
    if (preference === null) saveAutoStartPreference(enabled)
    console.log(`[Main] Inicio automático con Windows: ${enabled ? 'activado' : 'desactivado'}`)
  } catch (err) {
    console.error('[Main] No se pudo configurar el inicio automático:', err)
  }
}

function createTray() {
  if (tray) return

  tray = new Tray(createTrayIcon())
  tray.setToolTip('Gastos del Hogar')

  const rebuildMenu = () => {
    const packaged = app.isPackaged && process.platform === 'win32'
    const loginSettings = packaged ? app.getLoginItemSettings({ args: ['--hidden'] }) : { openAtLogin: false }
    const contextMenu = Menu.buildFromTemplate([
      { label: 'Abrir Gastos del Hogar', click: showMainWindow },
      { type: 'separator' },
      {
        label: 'Iniciar automáticamente con Windows',
        type: 'checkbox',
        enabled: packaged,
        checked: Boolean(loginSettings.openAtLogin),
        click: menuItem => {
          if (!app.isPackaged || process.platform !== 'win32') return
          try {
            setAutoStart(menuItem.checked)
          } catch (err) {
            console.error('[Main] No se pudo actualizar el inicio automático:', err)
            rebuildMenu()
          }
        },
      },
      { type: 'separator' },
      { label: 'Salir por completo', click: closeServerAndQuit },
    ])
    tray.setContextMenu(contextMenu)
  }

  rebuildMenu()
  tray.on('click', showMainWindow)
  tray.on('double-click', showMainWindow)
}

function publishFriendlyLanName() {
  try {
    bonjour = new Bonjour(error => {
      console.warn('[Main] No se pudo anunciar el nombre local:', error?.message || error)
    })
    bonjourService = bonjour.publish({
      name: 'Gastos del Hogar',
      host: 'gastosHogar',
      type: 'http',
      port: 3001,
      disableIPv6: true,
      txt: { app: 'gastos-del-hogar' },
    })
  } catch (err) {
    console.warn('[Main] Nombre local no disponible:', err.message)
  }
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1100,
    height: 700,
    minWidth: 860,
    minHeight: 560,
    title: 'Gastos del Hogar',
    backgroundColor: '#0f172a',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
    show: !startHidden,
  })

  mainWindow.once('ready-to-show', () => {
    if (!startHidden) mainWindow.show()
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

  mainWindow.on('close', event => {
    if (!isQuitting) {
      event.preventDefault()
      mainWindow.hide()
      if (!trayNotificationShown && Notification.isSupported()) {
        trayNotificationShown = true
        new Notification({
          title: 'Gastos del Hogar sigue activo',
          body: 'La app quedó en segundo plano y sigue disponible en la red local.',
        }).show()
      }
    }
  })
}

app.whenReady().then(() => {
  if (!gotTheLock) return
  configureDefaultAutoStart()
  startServer()
  publishFriendlyLanName()
  createWindow()
  createTray()

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('before-quit', () => {
  isQuitting = true
  if (bonjourService) {
    try { bonjourService.stop() } catch {}
  }
  if (bonjour) {
    try { bonjour.destroy() } catch {}
  }
})

app.on('window-all-closed', () => {
  // En Windows la app debe seguir corriendo en la bandeja.
  // El cierre definitivo se realiza desde el menú "Salir por completo".
})
