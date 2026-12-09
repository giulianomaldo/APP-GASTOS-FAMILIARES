import { useState, useEffect } from 'react'
import { getSaldos, resetAllGastos, getIntegrantes } from '../api'

// Mapa de nombres para mostrar de forma legible
const NOMBRE_DISPLAY = {
  STEV: 'Steve',
  LULUSA: 'Luana',
  NOE: 'Noe',
  MAXIMO: 'Máximo',
}
const display = (k) => NOMBRE_DISPLAY[k] || k

export default function DashboardGastos() {
  const [data, setData] = useState(null)
  const [integrantes, setIntegrantes] = useState([])
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState('')
  const [showResetModal, setShowResetModal] = useState(false)

  useEffect(() => { loadData() }, [])

  const loadData = async (isRefresh = false) => {
    try {
      isRefresh ? setRefreshing(true) : setLoading(true)
      setError('')
      const [result, ints] = await Promise.all([getSaldos(), getIntegrantes()])
      setData(result)
      setIntegrantes(ints)
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }

  const handleReset = async () => {
    try {
      await resetAllGastos()
      setShowResetModal(false)
      loadData()
    } catch (err) {
      alert(err.message)
    }
  }

  const formatMoney = (val) =>
    new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS' }).format(val || 0)

  if (loading) return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', height: '60vh', gap: 16 }}>
      <div style={{ fontSize: 40 }}>⏳</div>
      <p style={{ color: '#94a3b8', fontSize: 16 }}>Calculando saldos...</p>
    </div>
  )

  if (error) return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', height: '60vh', gap: 16 }}>
      <div style={{ fontSize: 40 }}>⚠️</div>
      <p style={{ color: '#ef4444', fontSize: 16 }}>Error al conectar con el servidor: {error}</p>
      <button className="btn" onClick={() => loadData()}>Reintentar</button>
    </div>
  )

  if (!data) return null

  const { totalGastos, aportes, deberiaAportar, saldos, liquidaciones } = data

  // Integrantes visibles (sin Máximo, no tiene saldo propio)
  const integrantesVisibles = integrantes.filter(i => i !== 'MAXIMO')

  return (
    <div>
      {/* ── Header ── */}
      <div className="flex-row justify-between mb-4">
        <div>
          <h1 className="page-title">Saldos y Resumen</h1>
          <p className="page-description">Estado financiero del mes actual.</p>
        </div>
        <div style={{ display: 'flex', gap: 12 }}>
          <button
            className="btn"
            onClick={() => loadData(true)}
            disabled={refreshing}
            style={{ background: 'rgba(255,255,255,0.07)', border: '1px solid rgba(255,255,255,0.15)', color: '#94a3b8' }}
          >
            {refreshing ? '⏳' : '🔄'} Actualizar
          </button>
          <button className="btn btn-danger" onClick={() => setShowResetModal(true)}>
            ⚠️ Reiniciar Cuentas
          </button>
        </div>
      </div>

      {/* ── Tarjeta total ── */}
      <div className="stats-grid">
        <div className="card stat-card" style={{ background: 'linear-gradient(135deg, rgba(59, 130, 246, 0.1), rgba(16, 185, 129, 0.1))' }}>
          <div className="stat-label">Total Gastado en la Casa</div>
          <div className="stat-value">{formatMoney(totalGastos)}</div>
        </div>
        {/* Mini tarjetas de saldo por persona */}
        {integrantesVisibles.map(persona => {
          const saldo = saldos[persona] || 0
          const pos = saldo >= 0
          return (
            <div key={persona} className="card stat-card" style={{
              background: pos
                ? 'linear-gradient(135deg, rgba(16, 185, 129, 0.08), rgba(5, 150, 105, 0.04))'
                : 'linear-gradient(135deg, rgba(239, 68, 68, 0.08), rgba(220, 38, 38, 0.04))'
            }}>
              <div className="stat-label">{display(persona)}</div>
              <div className="stat-value" style={{ fontSize: 22, color: pos ? '#10b981' : '#ef4444' }}>
                {pos ? '+' : ''}{formatMoney(saldo)}
              </div>
              <div style={{ fontSize: 12, color: '#64748b' }}>
                {pos ? '✅ A favor' : '🔴 Debe'}
              </div>
            </div>
          )
        })}
      </div>

      {/* ── Tarjeta liquidación ── */}
      <div className="card" style={{ marginTop: '24px', borderLeft: '4px solid #10b981', background: 'rgba(16, 185, 129, 0.04)' }}>
        <h3 style={{ fontSize: '18px', marginBottom: '16px', color: '#10b981' }}>🤝 ¿Cómo saldamos las cuentas?</h3>
        {liquidaciones && liquidaciones.length > 0 ? (
          <ul style={{ listStyle: 'none', padding: 0, margin: 0, display: 'flex', flexDirection: 'column', gap: '12px' }}>
            {liquidaciones.map((liq, idx) => (
              <li key={idx} style={{
                color: '#f8fafc', fontSize: '16px',
                display: 'flex', alignItems: 'center', gap: '10px',
                background: 'rgba(0,0,0,0.15)', borderRadius: 8, padding: '10px 16px'
              }}>
                <span>🔴</span>
                <strong>{display(liq.de)}</strong>
                <span style={{ color: '#94a3b8' }}>le transfiere</span>
                <span style={{ color: '#10b981', fontWeight: 'bold', fontSize: 17 }}>{formatMoney(liq.monto)}</span>
                <span style={{ color: '#94a3b8' }}>a</span>
                <strong>{display(liq.para)}</strong>
                <span>🟢</span>
              </li>
            ))}
          </ul>
        ) : (
          <p style={{ color: '#94a3b8', margin: 0, fontSize: 15 }}>🎉 ¡Están todos al día! Nadie le debe plata a nadie.</p>
        )}
      </div>

      {/* ── Tabla detalle ── */}
      <div className="table-container" style={{ marginTop: '24px' }}>
        <table>
          <thead>
            <tr>
              <th>Integrante</th>
              <th>Pagó de su bolsillo (+)</th>
              <th>Su consumo / Lo que le toca (-)</th>
              <th>Saldo Final (=)</th>
            </tr>
          </thead>
          <tbody>
            {integrantesVisibles.map(persona => {
              const saldo = saldos[persona] || 0
              const isPositive = saldo >= 0
              return (
                <tr key={persona}>
                  <td>
                    <span className={`badge ${persona.toLowerCase()}`}>{display(persona)}</span>
                    {persona === 'NOE' && (
                      <span style={{ fontSize: 11, color: '#64748b', marginLeft: 8 }}>
                        (incluye a Máximo)
                      </span>
                    )}
                  </td>
                  <td>{formatMoney(aportes[persona])}</td>
                  <td>{formatMoney(deberiaAportar[persona])}</td>
                  <td style={{ color: isPositive ? '#10b981' : '#ef4444', fontWeight: '700', fontSize: 16 }}>
                    {isPositive && saldo !== 0 ? '+' : ''}{formatMoney(saldo)}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>

      {/* ── Info card ── */}
      <div className="card" style={{ marginTop: '24px', background: 'rgba(0,0,0,0.15)' }}>
        <h3 style={{ fontSize: '16px', marginBottom: '12px', color: '#94a3b8' }}>💡 ¿Cómo se lee el saldo?</h3>
        <p style={{ color: '#64748b', fontSize: '14px', lineHeight: '1.7' }}>
          <strong style={{ color: '#94a3b8' }}>Fórmula:</strong> Pagó de su bolsillo <strong style={{ color: '#10b981' }}>(+)</strong> menos Su consumo <strong style={{ color: '#ef4444' }}>(-)</strong> = Saldo Final.<br />
          <strong style={{ color: '#10b981' }}>Verde (positivo):</strong> pagó de más → la casa le debe dinero.<br />
          <strong style={{ color: '#ef4444' }}>Rojo (negativo):</strong> consumió más de lo que puso → debe dinero a los que están en verde.
        </p>
      </div>

      {/* ── Modal reinicio ── */}
      {showResetModal && (
        <div className="modal-overlay">
          <div className="modal-content" style={{ maxWidth: 500, textAlign: 'center' }}>
            <div style={{ fontSize: 48, marginBottom: 16 }}>⚠️</div>
            <h2 className="modal-title" style={{ color: '#ef4444', marginBottom: 16 }}>¿Reiniciar todas las cuentas?</h2>
            <p style={{ color: '#94a3b8', marginBottom: 24, lineHeight: '1.6' }}>
              Esta acción borrará absolutamente <strong>todos los gastos</strong> para empezar el nuevo mes desde cero.<br /><br />
              Si querés conservar los datos, descargá el Excel antes de continuar.
            </p>
            <div className="modal-actions" style={{ justifyContent: 'center' }}>
              <button className="btn" onClick={() => setShowResetModal(false)} style={{ background: '#334155' }}>
                Cancelar
              </button>
              <button className="btn btn-danger" onClick={handleReset}>
                Sí, borrar todo
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
