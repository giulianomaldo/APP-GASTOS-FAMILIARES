function resolveApiBase() {
  if (typeof window === 'undefined') return 'http://127.0.0.1:3001/api'
  const { protocol, hostname, port } = window.location
  const isViteDevelopment = (hostname === 'localhost' || hostname === '127.0.0.1') && port === '5173'
  if (protocol === 'file:' || isViteDevelopment) return 'http://127.0.0.1:3001/api'
  return '/api'
}

const API_URL = resolveApiBase()

async function request(path, options) {
  const response = await fetch(`${API_URL}${path}`, options)
  if (!response.ok) {
    let message = `Error HTTP ${response.status}`
    try {
      const data = await response.json()
      if (data.error) message = data.error
    } catch {
      // Keep the HTTP status when the server does not return JSON.
    }
    throw new Error(message)
  }
  return response
}

async function getJson(path) {
  return (await request(path)).json()
}

async function sendJson(path, method, data) {
  return (await request(path, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  })).json()
}

// ─── GASTOS ────────────────────────────────────────────────────────

export async function getGastos() {
  return getJson('/gastos')
}

export async function getSaldos() {
  return getJson('/gastos/saldos')
}

export async function createGasto(gasto) {
  return sendJson('/gastos', 'POST', gasto)
}

export async function previewGasto(gasto) {
  return sendJson('/gastos/preview', 'POST', gasto)
}

export async function updateGasto(id, gasto) {
  return sendJson(`/gastos/${id}`, 'PUT', gasto)
}

export async function deleteGasto(id) {
  return (await request(`/gastos/${id}`, { method: 'DELETE' })).json()
}

export function getExcelExportUrl() {
  return `${API_URL}/excel/export`
}

export async function resetAllGastos() {
  return (await request('/gastos/reset/all', { method: 'DELETE' })).json()
}

// ─── INTEGRANTES ────────────────────────────────────────────────────────

export async function getIntegrantes() {
  return getJson('/gastos/integrantes')
}

export async function addIntegrante(nombre) {
  return sendJson('/gastos/integrantes', 'POST', { nombre })
}

// ─── CONFIGURACIÓN, PAGOS Y RED ─────────────────────────────────────────

export async function getConfiguracion() {
  return getJson('/configuracion')
}

export async function saveConfiguracion(configuration) {
  return sendJson('/configuracion', 'PUT', configuration)
}

export async function getPagos() {
  return getJson('/pagos')
}

export async function createPago(payment) {
  return sendJson('/pagos', 'POST', payment)
}

export async function deletePago(id) {
  return (await request(`/pagos/${id}`, { method: 'DELETE' })).json()
}

export async function getNetworkInfo() {
  return getJson('/network-info')
}
