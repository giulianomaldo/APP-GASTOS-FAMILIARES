import { useEffect, useState, useCallback } from 'react'
import { getProducts, getCategories, createProduct, updateProduct, deleteProduct } from '../api.js'

const EMPTY_FORM = {
  code: '', name: '', category: '', brand: '', description: '',
  unit: 'unidad', stock_quantity: '', min_stock: '',
  price: '', currency: 'ARS'
}

export default function Products() {
  const [products, setProducts]   = useState([])
  const [categories, setCategories] = useState([])
  const [loading, setLoading]     = useState(true)
  const [error, setError]         = useState('')

  // Filters
  const [search, setSearch]     = useState('')
  const [catFilter, setCatFilter] = useState('')
  const [stockFilter, setStockFilter] = useState('')

  // Modal
  const [modal, setModal]     = useState(null)   // null | 'add' | 'edit' | 'delete' | 'view'
  const [selected, setSelected] = useState(null)
  const [form, setForm]         = useState(EMPTY_FORM)
  const [formError, setFormError] = useState('')
  const [saving, setSaving]     = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const [p, c] = await Promise.all([
        getProducts({ search, category: catFilter, stock_status: stockFilter }),
        getCategories(),
      ])
      setProducts(p)
      setCategories(c)
    } catch (e) {
      setError(e.message)
    } finally {
      setLoading(false)
    }
  }, [search, catFilter, stockFilter])

  useEffect(() => { load() }, [load])

  // ─── Form helpers ────────────────────────────────────────────────────────────
  const openAdd = () => {
    setForm(EMPTY_FORM)
    setFormError('')
    setModal('add')
  }

  const openEdit = (p) => {
    setSelected(p)
    setForm({
      code: p.code, name: p.name, category: p.category,
      brand: p.brand || '', description: p.description || '',
      unit: p.unit, stock_quantity: p.stock_quantity, min_stock: p.min_stock,
      price: p.price || '', currency: p.currency || 'ARS'
    })
    setFormError('')
    setModal('edit')
  }

  const openDelete = (p) => { setSelected(p); setModal('delete') }
  const openView   = (p) => { setSelected(p); setModal('view') }

  const handleChange = (e) => {
    setForm(f => ({ ...f, [e.target.name]: e.target.value }))
  }

  const handleSave = async () => {
    setFormError('')
    if (!form.code.trim())     return setFormError('El código es obligatorio')
    if (!form.name.trim())     return setFormError('El nombre es obligatorio')
    if (!form.category.trim()) return setFormError('La categoría es obligatoria')

    setSaving(true)
    try {
      if (modal === 'add') {
        await createProduct(form)
      } else {
        await updateProduct(selected.code, form)
      }
      setModal(null)
      load()
    } catch (e) {
      setFormError(e.message)
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async () => {
    setSaving(true)
    try {
      await deleteProduct(selected.code)
      setModal(null)
      load()
    } catch (e) {
      setFormError(e.message)
    } finally {
      setSaving(false)
    }
  }

  const stockBadge = (p) => {
    if (p.stock_quantity === 0) return <span className="badge badge-zero">Sin Stock</span>
    if (p.stock_quantity <= p.min_stock) return <span className="badge badge-low">Stock Bajo</span>
    return <span className="badge badge-ok">OK</span>
  }

  return (
    <>
      <div className="page-header">
        <span className="page-title">📦 Stock / Productos</span>
        <div className="toolbar">
          <button className="btn btn-primary btn-sm" onClick={openAdd}>+ Nuevo Componente</button>
          <button className="btn btn-sm" onClick={load}>🔄</button>
        </div>
      </div>

      <div className="page-body">
        {/* Search Bar */}
        <div className="search-bar">
          <label style={{ margin: 0 }}>Buscar:</label>
          <input
            type="search"
            placeholder="Nombre, código, marca…"
            value={search}
            onChange={e => setSearch(e.target.value)}
            style={{ minWidth: 180 }}
          />
          <label style={{ margin: 0 }}>Categoría:</label>
          <select value={catFilter} onChange={e => setCatFilter(e.target.value)} style={{ minWidth: 140 }}>
            <option value="">— Todas —</option>
            {categories.map(c => <option key={c.name} value={c.name}>{c.name}</option>)}
          </select>
          <label style={{ margin: 0 }}>Estado:</label>
          <select value={stockFilter} onChange={e => setStockFilter(e.target.value)}>
            <option value="">— Todos —</option>
            <option value="ok">Stock OK</option>
            <option value="low">Stock Bajo</option>
            <option value="zero">Sin Stock</option>
          </select>
          <button className="btn btn-sm" onClick={() => { setSearch(''); setCatFilter(''); setStockFilter('') }}>
            ✕ Limpiar
          </button>
        </div>

        {error && <div className="alert alert-danger">{error}</div>}

        {loading ? <div className="loading">Cargando productos…</div> : (
          products.length === 0 ? (
            <div className="empty-state">
              <span className="empty-icon">📦</span>
              No hay productos que coincidan con los filtros.
              <br /><button className="btn btn-sm mt-2" onClick={openAdd}>+ Agregar primer componente</button>
            </div>
          ) : (
            <div className="table-wrapper">
              <table>
                <thead>
                  <tr>
                    <th>Código</th>
                    <th>Nombre</th>
                    <th>Marca</th>
                    <th>Categoría</th>
                    <th>Unidad</th>
                    <th className="text-right">Precio</th>
                    <th className="text-right">Stock</th>
                    <th className="text-right">Mín.</th>
                    <th>Estado</th>
                    <th className="text-center">Acciones</th>
                  </tr>
                </thead>
                <tbody>
                  {products.map(p => (
                    <tr key={p.code}>
                      <td className="text-muted">{p.code}</td>
                      <td
                        className="fw-bold"
                        style={{ cursor: 'pointer', color: '#003399' }}
                        onClick={() => openView(p)}
                        title="Ver detalles"
                      >
                        {p.name}
                      </td>
                      <td className="text-muted">{p.brand || '—'}</td>
                      <td>{p.category}</td>
                      <td className="text-muted">{p.unit}</td>
                      <td className="text-right">
                        {p.price > 0 ? (
                          <span>
                            {p.currency === 'USD' ? 'US$ ' : '$ '}
                            {p.price.toLocaleString('es-AR', { minimumFractionDigits: 2 })}
                          </span>
                        ) : (
                          <span className="text-muted">—</span>
                        )}
                      </td>
                      <td className="text-right fw-bold">{p.stock_quantity.toLocaleString('es-AR')}</td>
                      <td className="text-right text-muted">{p.min_stock}</td>
                      <td>{stockBadge(p)}</td>
                      <td className="text-center">
                        <div className="toolbar" style={{ justifyContent: 'center', gap: 2 }}>
                          <button className="btn btn-sm btn-icon" title="Editar" onClick={() => openEdit(p)}>✏️</button>
                          <button className="btn btn-sm btn-icon btn-danger" title="Eliminar" onClick={() => openDelete(p)}>🗑️</button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        )}

        <div className="text-muted" style={{ marginTop: 6 }}>
          {products.length} producto(s) mostrado(s)
        </div>
      </div>

      {/* ─── Add / Edit Modal ─────────────────────────────── */}
      {(modal === 'add' || modal === 'edit') && (
        <div className="modal-overlay" onClick={e => e.target === e.currentTarget && setModal(null)}>
          <div className="modal" style={{ width: 520 }}>
            <div className="modal-titlebar">
              <span>{modal === 'add' ? '➕ Nuevo Componente' : `✏️ Editar — ${selected?.code}`}</span>
              <button className="modal-close" onClick={() => setModal(null)}>✕</button>
            </div>
            <div className="modal-body">
              {formError && <div className="alert alert-danger">{formError}</div>}

              <div className="form-row">
                <div className="form-group">
                  <label>Código (SKU) *</label>
                  <input
                    type="text" name="code" value={form.code} onChange={handleChange}
                    placeholder="ej: RAM-DDR4-8GB-KIN"
                    disabled={modal === 'edit'}
                  />
                </div>
                <div className="form-group">
                  <label>Nombre *</label>
                  <input type="text" name="name" value={form.name} onChange={handleChange} placeholder="ej: Memoria RAM 8GB DDR4" />
                </div>
              </div>

              <div className="form-row">
                <div className="form-group">
                  <label>Categoría *</label>
                  <select name="category" value={form.category} onChange={handleChange}>
                    <option value="">— Seleccionar —</option>
                    {categories.map(c => <option key={c.name} value={c.name}>{c.name}</option>)}
                  </select>
                </div>
                <div className="form-group">
                  <label>Marca</label>
                  <input type="text" name="brand" value={form.brand} onChange={handleChange} placeholder="ej: Kingston, Seagate…" />
                </div>
              </div>

              <div className="form-row">
                <div className="form-group">
                  <label>Unidad</label>
                  <select name="unit" value={form.unit} onChange={handleChange}>
                    <option value="unidad">Unidad</option>
                    <option value="pieza">Pieza</option>
                    <option value="caja">Caja</option>
                    <option value="metro">Metro</option>
                    <option value="par">Par</option>
                  </select>
                </div>
                <div className="form-group">
                  <label>{modal === 'add' ? 'Stock Inicial' : 'Stock Mínimo (alerta)'}</label>
                  {modal === 'add'
                    ? <input type="number" name="stock_quantity" value={form.stock_quantity} onChange={handleChange} min="0" placeholder="0" />
                    : <input type="number" name="min_stock" value={form.min_stock} onChange={handleChange} min="0" placeholder="0" />
                  }
                </div>
                {modal === 'add' && (
                  <div className="form-group">
                    <label>Stock Mínimo (alerta)</label>
                    <input type="number" name="min_stock" value={form.min_stock} onChange={handleChange} min="0" placeholder="0" />
                  </div>
                )}
              </div>

              <div className="form-row">
                <div className="form-group" style={{ flex: '0 0 120px' }}>
                  <label>Moneda</label>
                  <select name="currency" value={form.currency} onChange={handleChange}>
                    <option value="ARS">ARS ($)</option>
                    <option value="USD">USD (US$)</option>
                  </select>
                </div>
                <div className="form-group">
                  <label>Precio Unitario</label>
                  <input type="number" name="price" value={form.price} onChange={handleChange} min="0" step="0.01" placeholder="0.00" />
                </div>
              </div>

              <div className="form-row">
                <div className="form-group full">
                  <label>Descripción</label>
                  <textarea name="description" value={form.description} onChange={handleChange} rows={3} placeholder="Descripción, especificaciones técnicas…" />
                </div>
              </div>
            </div>
            <div className="modal-footer">
              <button className="btn" onClick={() => setModal(null)} disabled={saving}>Cancelar</button>
              <button className="btn btn-primary" onClick={handleSave} disabled={saving}>
                {saving ? 'Guardando…' : '💾 Guardar'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ─── View Modal ───────────────────────────────────── */}
      {modal === 'view' && selected && (
        <div className="modal-overlay" onClick={e => e.target === e.currentTarget && setModal(null)}>
          <div className="modal" style={{ width: 420 }}>
            <div className="modal-titlebar">
              <span>📦 {selected.name}</span>
              <button className="modal-close" onClick={() => setModal(null)}>✕</button>
            </div>
            <div className="modal-body">
              <table style={{ width: '100%', fontSize: 12, borderCollapse: 'collapse' }}>
                <tbody>
                  {[
                    ['Código', selected.code],
                    ['Nombre', selected.name],
                    ['Marca', selected.brand || '—'],
                    ['Categoría', selected.category],
                    ['Unidad', selected.unit],
                    ['Precio', selected.price > 0 ? `${selected.currency === 'USD' ? 'US$' : '$'} ${selected.price.toLocaleString('es-AR', { minimumFractionDigits: 2 })}` : '—'],
                    ['Stock Actual', <strong>{selected.stock_quantity} {selected.unit}</strong>],
                    ['Stock Mínimo', selected.min_stock],
                    ['Descripción', selected.description || '—'],
                    ['Creado', selected.created_at],
                    ['Actualizado', selected.updated_at],
                  ].map(([k, v]) => (
                    <tr key={k} style={{ borderBottom: '1px solid #E0DDD5' }}>
                      <td style={{ padding: '4px 8px', fontWeight: 700, width: '40%', background: '#F5F3EE' }}>{k}</td>
                      <td style={{ padding: '4px 8px' }}>{v}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="modal-footer">
              <button className="btn" onClick={() => setModal(null)}>Cerrar</button>
              <button className="btn btn-primary" onClick={() => openEdit(selected)}>✏️ Editar</button>
            </div>
          </div>
        </div>
      )}

      {/* ─── Delete Modal ─────────────────────────────────── */}
      {modal === 'delete' && selected && (
        <div className="modal-overlay" onClick={e => e.target === e.currentTarget && setModal(null)}>
          <div className="modal" style={{ width: 360 }}>
            <div className="modal-titlebar">
              <span>🗑️ Eliminar Producto</span>
              <button className="modal-close" onClick={() => setModal(null)}>✕</button>
            </div>
            <div className="modal-body">
              {formError && <div className="alert alert-danger">{formError}</div>}
              <p style={{ fontSize: 12 }}>
                ¿Seguro que desea eliminar <strong>{selected.name}</strong> ({selected.code})?
                <br /><br />
                Se eliminarán también todos los movimientos de stock asociados.
                <br /><span style={{ color: '#842029' }}>Esta acción no se puede deshacer.</span>
              </p>
            </div>
            <div className="modal-footer">
              <button className="btn" onClick={() => setModal(null)} disabled={saving}>Cancelar</button>
              <button className="btn btn-danger" onClick={handleDelete} disabled={saving}>
                {saving ? 'Eliminando…' : '🗑️ Eliminar'}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
