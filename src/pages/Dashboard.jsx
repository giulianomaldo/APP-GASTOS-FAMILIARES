import { useEffect, useState } from 'react'
import { getProducts, getMovements } from '../api.js'
import { useNavigate } from 'react-router-dom'

export default function Dashboard() {
  const navigate = useNavigate()
  const [products, setProducts]   = useState([])
  const [movements, setMovements] = useState([])
  const [loading, setLoading]     = useState(true)

  useEffect(() => {
    Promise.all([getProducts(), getMovements({ limit: 15 })])
      .then(([p, m]) => { setProducts(p); setMovements(m) })
      .catch(console.error)
      .finally(() => setLoading(false))
  }, [])

  const totalProducts = products.length
  const totalStock    = products.reduce((s, p) => s + p.stock_quantity, 0)
  const lowStock      = products.filter(p => p.stock_quantity <= p.min_stock && p.stock_quantity > 0)
  const zeroStock     = products.filter(p => p.stock_quantity === 0)

  if (loading) return (
    <>
      <div className="page-header"><span className="page-title">🖥️ Dashboard</span></div>
      <div className="loading">Cargando…</div>
    </>
  )

  return (
    <>
      <div className="page-header">
        <span className="page-title">🖥️ Dashboard — Resumen de Stock</span>
        <button className="btn btn-sm" onClick={() => { setLoading(true); Promise.all([getProducts(), getMovements({ limit: 15 })]).then(([p,m])=>{setProducts(p);setMovements(m)}).finally(()=>setLoading(false)) }}>
          🔄 Actualizar
        </button>
      </div>

      <div className="page-body">
        {/* Stat Cards */}
        <div className="stats-grid">
          <div className="stat-card">
            <span className="stat-card-label">Total Productos</span>
            <span className="stat-card-value">{totalProducts}</span>
            <span className="stat-card-sub">tipos registrados</span>
          </div>
          <div className="stat-card">
            <span className="stat-card-label">Unidades Totales</span>
            <span className="stat-card-value">{totalStock.toLocaleString('es-AR')}</span>
            <span className="stat-card-sub">en stock</span>
          </div>
          <div className="stat-card">
            <span className="stat-card-label">Stock Bajo</span>
            <span className="stat-card-value" style={{ color: lowStock.length > 0 ? '#856404' : '#155724' }}>
              {lowStock.length}
            </span>
            <span className="stat-card-sub">productos bajo mínimo</span>
          </div>
          <div className="stat-card">
            <span className="stat-card-label">Sin Stock</span>
            <span className="stat-card-value" style={{ color: zeroStock.length > 0 ? '#842029' : '#155724' }}>
              {zeroStock.length}
            </span>
            <span className="stat-card-sub">productos agotados</span>
          </div>
        </div>

        {/* Alerts */}
        {zeroStock.length > 0 && (
          <div className="alert alert-danger" style={{ marginBottom: 8 }}>
            ⚠️ <strong>Sin Stock:</strong> {zeroStock.map(p => p.name).join(', ')}
          </div>
        )}
        {lowStock.length > 0 && (
          <div className="alert alert-warning">
            ⚠️ <strong>Stock Bajo:</strong> {lowStock.map(p => `${p.name} (${p.stock_quantity} ${p.unit})`).join(', ')}
          </div>
        )}

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
          {/* Últimos movimientos */}
          <div className="groupbox" style={{ position: 'relative', paddingTop: 8 }}>
            <span className="groupbox-legend">Últimos Movimientos</span>
            <div className="groupbox-body" style={{ padding: '10px 8px 8px' }}>
              {movements.length === 0 ? (
                <div className="empty-state" style={{ padding: '16px' }}>Sin movimientos registrados</div>
              ) : (
                <div className="table-wrapper">
                  <table>
                    <thead>
                      <tr>
                        <th>Producto</th>
                        <th>Tipo</th>
                        <th className="text-right">Cant.</th>
                        <th>Motivo</th>
                        <th>Fecha</th>
                      </tr>
                    </thead>
                    <tbody>
                      {movements.map(m => (
                        <tr key={m.id}>
                          <td>{m.product_name}</td>
                          <td>
                            <span className={`badge badge-${m.type}`}>
                              {m.type === 'entrada' ? '▲ Entrada' : '▼ Salida'}
                            </span>
                          </td>
                          <td className="text-right fw-bold">{m.quantity}</td>
                          <td className="text-muted">{m.reason || '—'}</td>
                          <td className="text-muted">{m.created_at?.slice(0,16)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>

          {/* Productos con stock bajo */}
          <div className="groupbox" style={{ position: 'relative', paddingTop: 8 }}>
            <span className="groupbox-legend">Productos con Stock Bajo o Sin Stock</span>
            <div className="groupbox-body" style={{ padding: '10px 8px 8px' }}>
              {lowStock.length === 0 && zeroStock.length === 0 ? (
                <div className="empty-state" style={{ padding: '16px' }}>
                  ✅ Todo el stock está en niveles normales
                </div>
              ) : (
                <div className="table-wrapper">
                  <table>
                    <thead>
                      <tr>
                        <th>Código</th>
                        <th>Producto</th>
                        <th className="text-right">Actual</th>
                        <th className="text-right">Mínimo</th>
                        <th>Estado</th>
                      </tr>
                    </thead>
                    <tbody>
                      {[...zeroStock, ...lowStock].map(p => (
                        <tr key={p.code}>
                          <td className="text-muted">{p.code}</td>
                          <td>{p.name}</td>
                          <td className="text-right fw-bold">{p.stock_quantity}</td>
                          <td className="text-right">{p.min_stock}</td>
                          <td>
                            {p.stock_quantity === 0
                              ? <span className="badge badge-zero">Sin Stock</span>
                              : <span className="badge badge-low">Stock Bajo</span>
                            }
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              <div style={{ marginTop: 8 }}>
                <button className="btn btn-sm" onClick={() => navigate('/movement')}>
                  + Registrar Ingreso
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </>
  )
}
