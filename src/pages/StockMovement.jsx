import { useEffect, useState } from 'react'
import { getProducts, getMovements, createMovement } from '../api.js'

const EMPTY = { product_code: '', type: 'entrada', quantity: '', reason: '', notes: '' }

const REASONS_ENTRADA = ['Compra', 'Devolución de cliente', 'Ajuste de inventario', 'Otro']
const REASONS_SALIDA  = ['Venta', 'Uso interno', 'Devolución a proveedor', 'Pérdida / daño', 'Ajuste de inventario', 'Otro']

export default function StockMovement() {
  const [products,  setProducts]  = useState([])
  const [movements, setMovements] = useState([])
  const [form, setForm]     = useState(EMPTY)
  const [error, setError]   = useState('')
  const [success, setSuccess] = useState('')
  const [saving, setSaving] = useState(false)
  const [selectedProduct, setSelectedProduct] = useState(null)

  // Filters for history
  const [filterCode, setFilterCode] = useState('')
  const [filterType, setFilterType] = useState('')

  useEffect(() => {
    getProducts().then(setProducts).catch(console.error)
    loadMovements()
  }, [])

  const loadMovements = () => {
    getMovements({ limit: 100 })
      .then(setMovements)
      .catch(console.error)
  }

  const handleChange = (e) => {
    const { name, value } = e.target
    setForm(f => ({ ...f, [name]: value }))
    setError('')
    setSuccess('')

    if (name === 'product_code') {
      const p = products.find(p => p.code === value)
      setSelectedProduct(p || null)
    }
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')
    setSuccess('')

    if (!form.product_code) return setError('Seleccione un producto')
    if (!form.quantity || parseFloat(form.quantity) <= 0) return setError('Ingrese una cantidad válida')

    setSaving(true)
    try {
      const result = await createMovement({
        ...form,
        quantity: parseFloat(form.quantity),
      })
      const p = products.find(p => p.code === form.product_code)
      setSuccess(
        `✅ ${form.type === 'entrada' ? 'Ingreso' : 'Salida'} registrado. ` +
        `Stock actual de "${p?.name}": ${result.new_stock} ${p?.unit || 'unidades'}`
      )
      setForm(f => ({ ...f, quantity: '', reason: '', notes: '' }))
      // Refresh product list (stock changed)
      getProducts().then(setProducts)
      loadMovements()
    } catch (e) {
      setError(e.message)
    } finally {
      setSaving(false)
    }
  }

  const filteredMovements = movements.filter(m => {
    if (filterCode && m.product_code !== filterCode) return false
    if (filterType && m.type !== filterType) return false
    return true
  })

  const reasons = form.type === 'entrada' ? REASONS_ENTRADA : REASONS_SALIDA

  return (
    <>
      <div className="page-header">
        <span className="page-title">🔄 Registrar Movimiento de Stock</span>
      </div>

      <div className="page-body">
        <div style={{ display: 'grid', gridTemplateColumns: '340px 1fr', gap: 12 }}>

          {/* ─── Form Panel ─────────────────────────────── */}
          <div>
            <div className="groupbox" style={{ paddingTop: 8, position: 'relative' }}>
              <span className="groupbox-legend">Nuevo Movimiento</span>
              <div className="groupbox-body">
                {error   && <div className="alert alert-danger"   style={{ marginBottom: 8 }}>{error}</div>}
                {success && <div className="alert alert-success"  style={{ marginBottom: 8 }}>{success}</div>}

                <form onSubmit={handleSubmit}>
                  <div className="form-group" style={{ marginBottom: 8 }}>
                    <label>Tipo de Movimiento *</label>
                    <div style={{ display: 'flex', gap: 6 }}>
                      <button
                        type="button"
                        className={`btn${form.type === 'entrada' ? ' btn-success' : ''}`}
                        style={{ flex: 1 }}
                        onClick={() => setForm(f => ({ ...f, type: 'entrada', reason: '' }))}
                      >
                        ▲ Entrada
                      </button>
                      <button
                        type="button"
                        className={`btn${form.type === 'salida' ? ' btn-danger' : ''}`}
                        style={{ flex: 1 }}
                        onClick={() => setForm(f => ({ ...f, type: 'salida', reason: '' }))}
                      >
                        ▼ Salida (Venta)
                      </button>
                    </div>
                  </div>

                  <div className="form-group" style={{ marginBottom: 8 }}>
                    <label>Producto *</label>
                    <select name="product_code" value={form.product_code} onChange={handleChange}>
                      <option value="">— Seleccionar producto —</option>
                      {products.map(p => (
                        <option key={p.code} value={p.code}>
                          [{p.code}] {p.name} — Stock: {p.stock_quantity} {p.unit}
                        </option>
                      ))}
                    </select>
                  </div>

                  {selectedProduct && (
                    <div className="alert alert-info" style={{ marginBottom: 8, fontSize: 11 }}>
                      📦 <strong>{selectedProduct.name}</strong>
                      &nbsp;|&nbsp; Stock actual: <strong>{selectedProduct.stock_quantity} {selectedProduct.unit}</strong>
                      &nbsp;|&nbsp; Mínimo: {selectedProduct.min_stock}
                    </div>
                  )}

                  <div className="form-group" style={{ marginBottom: 8 }}>
                    <label>Cantidad *</label>
                    <input
                      type="number"
                      name="quantity"
                      value={form.quantity}
                      onChange={handleChange}
                      min="0.001"
                      step="any"
                      placeholder="0"
                    />
                  </div>

                  <div className="form-group" style={{ marginBottom: 8 }}>
                    <label>Motivo</label>
                    <select name="reason" value={form.reason} onChange={handleChange}>
                      <option value="">— Seleccionar —</option>
                      {reasons.map(r => <option key={r} value={r}>{r}</option>)}
                    </select>
                  </div>

                  <div className="form-group" style={{ marginBottom: 10 }}>
                    <label>Notas (opcional)</label>
                    <textarea name="notes" value={form.notes} onChange={handleChange} rows={2} placeholder="Observaciones adicionales…" />
                  </div>

                  <button
                    type="submit"
                    className={`btn w-100 ${form.type === 'entrada' ? 'btn-success' : 'btn-danger'}`}
                    disabled={saving}
                    style={{ justifyContent: 'center' }}
                  >
                    {saving ? 'Registrando…' : (form.type === 'entrada' ? '▲ Registrar Ingreso' : '▼ Registrar Salida / Venta')}
                  </button>
                </form>
              </div>
            </div>
          </div>

          {/* ─── History Panel ──────────────────────────── */}
          <div>
            <div className="groupbox" style={{ paddingTop: 8, position: 'relative', height: '100%' }}>
              <span className="groupbox-legend">Historial de Movimientos</span>
              <div className="groupbox-body" style={{ padding: '10px 8px 8px' }}>
                {/* Mini filter */}
                <div style={{ display: 'flex', gap: 6, marginBottom: 8, flexWrap: 'wrap' }}>
                  <select
                    value={filterCode}
                    onChange={e => setFilterCode(e.target.value)}
                    style={{ flex: 1, minWidth: 160, maxWidth: 260 }}
                  >
                    <option value="">— Todos los productos —</option>
                    {products.map(p => <option key={p.code} value={p.code}>{p.name}</option>)}
                  </select>
                  <select value={filterType} onChange={e => setFilterType(e.target.value)} style={{ width: 120 }}>
                    <option value="">— Todos —</option>
                    <option value="entrada">▲ Entradas</option>
                    <option value="salida">▼ Salidas</option>
                  </select>
                  <button className="btn btn-sm" onClick={() => { setFilterCode(''); setFilterType('') }}>✕</button>
                </div>

                <div className="table-wrapper" style={{ maxHeight: 420, overflowY: 'auto' }}>
                  <table>
                    <thead>
                      <tr>
                        <th>Fecha</th>
                        <th>Producto</th>
                        <th>Tipo</th>
                        <th className="text-right">Cant.</th>
                        <th>Motivo</th>
                        <th>Notas</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredMovements.length === 0 ? (
                        <tr><td colSpan={6} className="empty-state">Sin movimientos registrados</td></tr>
                      ) : filteredMovements.map(m => (
                        <tr key={m.id}>
                          <td className="text-muted" style={{ whiteSpace: 'nowrap' }}>{m.created_at?.slice(0,16)}</td>
                          <td>{m.product_name}</td>
                          <td><span className={`badge badge-${m.type}`}>{m.type === 'entrada' ? '▲ Entrada' : '▼ Salida'}</span></td>
                          <td className="text-right fw-bold">{m.quantity}</td>
                          <td className="text-muted">{m.reason || '—'}</td>
                          <td className="text-muted">{m.notes || '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <div className="text-muted" style={{ marginTop: 4 }}>{filteredMovements.length} registros</div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </>
  )
}
