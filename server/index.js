const express = require('express')
const cors = require('cors')
const fs = require('fs')
const os = require('os')
const path = require('path')
const net = require('net')

const app = express()
const PORT = Number(process.env.PORT) || 3001
const DIST_PATH = path.join(__dirname, '../dist')

function isPrivateIPv4(address) {
  const octets = address.split('.').map(Number)
  return octets[0] === 10 ||
    (octets[0] === 172 && octets[1] >= 16 && octets[1] <= 31) ||
    (octets[0] === 192 && octets[1] === 168)
}

function isLikelyVirtualAddress(address) {
  return /^192\.168\.(56|99)\./.test(address) || /^10\.0\.75\./.test(address)
}

function networkInfo() {
  const interfaces = os.networkInterfaces()
  const candidates = []
  const virtualName = /(virtual|vmware|virtualbox|hyper-v|vEthernet|docker|wsl|loopback|bluetooth|tailscale|zerotier|vpn|tunnel)/i

  for (const [name, addresses] of Object.entries(interfaces)) {
    if (virtualName.test(name)) continue
    for (const address of addresses || []) {
      if (address.internal || (address.family !== 'IPv4' && address.family !== 4) ||
        !net.isIPv4(address.address) || isLikelyVirtualAddress(address.address)) continue
      candidates.push({
        interface: name,
        address: address.address,
        private: isPrivateIPv4(address.address),
        preferredInterface: /(wi-?fi|wireless|ethernet|lan)/i.test(name),
      })
    }
  }

  candidates.sort((left, right) =>
    Number(right.private) - Number(left.private) ||
    Number(right.preferredInterface) - Number(left.preferredInterface)
  )
  const selected = candidates[0] || null
  return {
    ip: selected ? selected.address : null,
    interface: selected ? selected.interface : null,
    url: selected ? 'http://' + selected.address + ':' + PORT : null,
    port: PORT,
    available: Boolean(selected),
  }
}

function isAllowedOrigin(origin) {
  if (!origin || origin === 'null' || origin === 'http://localhost:5173' || origin === 'http://127.0.0.1:5173') {
    return true
  }
  try {
    const parsed = new URL(origin)
    if (parsed.protocol !== 'http:' || Number(parsed.port) !== PORT) return false
    if (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1') return true
    return Object.values(os.networkInterfaces())
      .flat()
      .some(address => address && !address.internal &&
        (address.family === 'IPv4' || address.family === 4) &&
        address.address === parsed.hostname)
  } catch {
    return false
  }
}

app.use(cors({
  origin(origin, callback) {
    const allowed = isAllowedOrigin(origin)
    callback(allowed ? null : new Error('Origen no permitido'), allowed)
  },
}))
app.use(express.json({ limit: '1mb' }))
app.use(express.urlencoded({ extended: true, limit: '1mb' }))

app.use('/api/gastos', require('./routes/gastos'))
app.use('/api/configuracion', require('./routes/configuration'))
app.use('/api/pagos', require('./routes/payments'))
app.use('/api/excel', require('./routes/excel'))
app.get('/api/network-info', (_req, res) => res.json(networkInfo()))
app.get('/api/ping', (_req, res) => res.json({ ok: true }))

if (fs.existsSync(path.join(DIST_PATH, 'index.html'))) {
  app.use(express.static(DIST_PATH))
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api/')) return res.status(404).json({ error: 'Ruta API no encontrada' })
    res.sendFile(path.join(DIST_PATH, 'index.html'), error => {
      if (error) next(error)
    })
  })
}

const server = app.listen(PORT, '0.0.0.0', () => {
  const info = networkInfo()
  console.log('[Server] Escuchando en 0.0.0.0:' + PORT)
  if (info.url) console.log('[Server] Acceso por red local: ' + info.url)
  else console.warn('[Server] No se detectó una IPv4 local para acceso por red.')
})

module.exports = app
module.exports.server = server
module.exports.networkInfo = networkInfo
