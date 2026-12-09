// api.js
const API_URL = 'http://127.0.0.1:3001/api'

// ─── GASTOS ────────────────────────────────────────────────────────

export async function getGastos() {
  const res = await fetch(`${API_URL}/gastos`)
  if (!res.ok) throw new Error('Error al obtener gastos')
  return res.json()
}

export async function getSaldos() {
  const res = await fetch(`${API_URL}/gastos/saldos`)
  if (!res.ok) throw new Error('Error al obtener saldos')
  return res.json()
}

export async function createGasto(gasto) {
  const res = await fetch(`${API_URL}/gastos`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(gasto),
  })
  if (!res.ok) {
    const data = await res.json()
    throw new Error(data.error || 'Error al crear gasto')
  }
  return res.json()
}

export async function updateGasto(id, gasto) {
  const res = await fetch(`${API_URL}/gastos/${id}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(gasto),
  })
  if (!res.ok) {
    const data = await res.json()
    throw new Error(data.error || 'Error al actualizar gasto')
  }
  return res.json()
}

export async function deleteGasto(id) {
  const res = await fetch(`${API_URL}/gastos/${id}`, {
    method: 'DELETE',
  })
  if (!res.ok) {
    const data = await res.json()
    throw new Error(data.error || 'Error al eliminar gasto')
  }
  return res.json()
}

export function getExcelExportUrl() {
  return `${API_URL}/excel/export`
}

export async function resetAllGastos() {
  const res = await fetch(`${API_URL}/gastos/reset/all`, { method: 'DELETE' })
  if (!res.ok) throw new Error('Error al reiniciar gastos')
  return res.json()
}

// ─── INTEGRANTES ────────────────────────────────────────────────────────

export async function getIntegrantes() {
  const res = await fetch(`${API_URL}/gastos/integrantes`)
  if (!res.ok) throw new Error('Error al obtener integrantes')
  return res.json()
}

export async function addIntegrante(nombre) {
  const res = await fetch(`${API_URL}/gastos/integrantes`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ nombre })
  })
  if (!res.ok) throw new Error('Error al añadir integrante')
  return res.json()
}
