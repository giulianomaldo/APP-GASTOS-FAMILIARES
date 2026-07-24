// Central API helper — all requests go through http://localhost:3001/api
const BASE = 'http://127.0.0.1:3001/api'

async function request(method, path, body) {
  const opts = {
    method,
    headers: { 'Content-Type': 'application/json' },
  }
  if (body !== undefined) opts.body = JSON.stringify(body)

  const res = await fetch(`${BASE}${path}`, opts)
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`)
  return data
}

// ─── Categories ──────────────────────────────────────────────────────────────
export const getCategories = ()                    => request('GET',    '/categories')
export const createCategory = (body)               => request('POST',   '/categories', body)
export const updateCategory = (name, body)         => request('PUT',    `/categories/${encodeURIComponent(name)}`, body)
export const deleteCategory = (name)               => request('DELETE', `/categories/${encodeURIComponent(name)}`)

// ─── Products ────────────────────────────────────────────────────────────────
export const getProducts = (params = {}) => {
  const qs = new URLSearchParams(params).toString()
  return request('GET', `/products${qs ? '?' + qs : ''}`)
}
export const getProduct    = (code)   => request('GET',    `/products/${encodeURIComponent(code)}`)
export const createProduct = (body)   => request('POST',   '/products', body)
export const updateProduct = (code, body) => request('PUT', `/products/${encodeURIComponent(code)}`, body)
export const deleteProduct = (code)   => request('DELETE', `/products/${encodeURIComponent(code)}`)

// ─── Movements ───────────────────────────────────────────────────────────────
export const getMovements    = (params = {}) => {
  const qs = new URLSearchParams(params).toString()
  return request('GET', `/movements${qs ? '?' + qs : ''}`)
}
export const createMovement  = (body) => request('POST', '/movements', body)

// ─── Excel ───────────────────────────────────────────────────────────────────
export async function exportExcel() {
  const res = await fetch(`${BASE}/excel/export`)
  if (!res.ok) throw new Error('Error al exportar')
  const blob = await res.blob()
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `stock_${new Date().toISOString().slice(0,10)}.xlsx`
  a.click()
  URL.revokeObjectURL(url)
}

export async function importExcel(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = async (e) => {
      try {
        const base64 = e.target.result.split(',')[1]
        const result = await request('POST', '/excel/import', { fileBase64: base64 })
        resolve(result)
      } catch (err) {
        reject(err)
      }
    }
    reader.onerror = reject
    reader.readAsDataURL(file)
  })
}
