import { useState, useEffect } from 'react'
import { getGastos, getIntegrantes, getSaldos } from '../api'

const NOMBRE_DISPLAY = { STEV: 'Steve', LULUSA: 'Luana', NOE: 'Noe', MAXIMO: 'Máximo' }
const display = (k) => NOMBRE_DISPLAY[k] || k

export default function DetallePersona() {
  const [gastos, setGastos] = useState([])
  const [integrantes, setIntegrantes] = useState([])
  const [saldosData, setSaldosData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [persona, setPersona] = useState('STEV')

  useEffect(() => {
    loadAll()
  }, [])

  const loadAll = async () => {
    try {
      setLoading(true)
      const [gastosData, integrantesData, saldosRes] = await Promise.all([getGastos(), getIntegrantes(), getSaldos()])
      setGastos(gastosData)
      setIntegrantes(integrantesData)
      setSaldosData(saldosRes)
      if (integrantesData.length > 0 && !integrantesData.includes(persona)) {
        setPersona(integrantesData[0])
      }
    } catch (err) {
      alert(err.message)
    } finally {
      setLoading(false)
    }
  }

  const formatMoney = (val) => new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS' }).format(val)

  // Filtrar los gastos en los que la persona elegida participa
  const gastosFiltrados = gastos.map(g => {
    const inv = g.involucrados || integrantes
    let participa = false
    let suCuota = 0

    if (inv.length > 0) {
      const cuota = g.monto / inv.length
      
      if (inv.includes(persona)) {
        participa = true
        suCuota += cuota
      }
      
      if (persona === 'NOE' && inv.includes('MAXIMO')) {
        participa = true
        suCuota += cuota
      }
    }

    return { ...g, participa, suCuota, inv }
  }).filter(g => g.participa)

  const totalSuParte = gastosFiltrados.reduce((acc, g) => acc + g.suCuota, 0)
  const payerOptions = integrantes.filter(i => i !== 'MAXIMO')

  const saldoFinal = saldosData ? saldosData.saldos[persona] : 0
  const isDeuda = saldoFinal < 0
  
  const deudasPendientes = saldosData ? saldosData.liquidaciones.filter(l => l.de === persona) : []
  const dineroAFavor = saldosData ? saldosData.liquidaciones.filter(l => l.para === persona) : []

  return (
    <div>
      <div className="flex-row justify-between mb-4">
        <div>
          <h1 className="page-title">Detalle Individual</h1>
          <p className="page-description">Revisa exactamente qué estás pagando y tu estado de cuentas.</p>
        </div>
      </div>

      <div className="card" style={{ marginBottom: 24, display: 'flex', gap: 16, alignItems: 'center' }}>
        <label style={{ color: '#e2e8f0', fontWeight: 'bold' }}>Ver estado de cuenta de:</label>
        <select 
          className="select" 
          value={persona} 
          onChange={e => setPersona(e.target.value)}
          style={{ width: 250 }}
        >
          {payerOptions.map(nombre => (
            <option key={nombre} value={nombre}>
              {nombre === 'NOE' ? 'Noe (Incluye a Máximo)' : display(nombre)}
            </option>
          ))}
        </select>
      </div>

      <div className="stats-grid" style={{ marginBottom: 24 }}>
        <div className="card stat-card" style={{ background: 'linear-gradient(135deg, rgba(239, 68, 68, 0.1), rgba(245, 158, 11, 0.1))' }}>
          <div className="stat-label">Total en Consumos (Lo que gastó)</div>
          <div className="stat-value">{formatMoney(totalSuParte)}</div>
        </div>
        
        <div className="card stat-card" style={{ background: isDeuda ? 'linear-gradient(135deg, rgba(239, 68, 68, 0.15), rgba(220, 38, 38, 0.1))' : 'linear-gradient(135deg, rgba(16, 185, 129, 0.15), rgba(5, 150, 105, 0.1))' }}>
          <div className="stat-label">{isDeuda ? '🔴 Deuda Total (Debe)' : '🟢 Saldo a Favor (Le deben)'}</div>
          <div className="stat-value" style={{ color: isDeuda ? '#ef4444' : '#10b981', fontSize: 28 }}>{formatMoney(Math.abs(saldoFinal))}</div>
        </div>
      </div>

      {isDeuda && deudasPendientes.length > 0 && (
        <div className="card" style={{ marginBottom: 24, borderLeft: '4px solid #ef4444', background: 'rgba(239, 68, 68, 0.05)' }}>
          <h3 style={{ fontSize: '18px', marginBottom: '12px', color: '#ef4444' }}>¿A quién le debe esta plata?</h3>
          <ul style={{ listStyle: 'none', padding: 0, margin: 0, display: 'flex', flexDirection: 'column', gap: '8px' }}>
            {deudasPendientes.map((liq, idx) => (
              <li key={idx} style={{ color: '#f8fafc', fontSize: '15px', background: 'rgba(0,0,0,0.15)', borderRadius: 8, padding: '10px 16px' }}>
                Tiene que transferirle <span style={{ color: '#ef4444', fontWeight: 'bold' }}>{formatMoney(liq.monto)}</span> a <strong>{display(liq.para)}</strong>
              </li>
            ))}
          </ul>
        </div>
      )}

      {!isDeuda && saldoFinal > 0.01 && dineroAFavor.length > 0 && (
        <div className="card" style={{ marginBottom: 24, borderLeft: '4px solid #10b981', background: 'rgba(16, 185, 129, 0.05)' }}>
          <h3 style={{ fontSize: '18px', marginBottom: '12px', color: '#10b981' }}>¿Quién le tiene que pagar?</h3>
          <ul style={{ listStyle: 'none', padding: 0, margin: 0, display: 'flex', flexDirection: 'column', gap: '8px' }}>
            {dineroAFavor.map((liq, idx) => (
              <li key={idx} style={{ color: '#f8fafc', fontSize: '15px', background: 'rgba(0,0,0,0.15)', borderRadius: 8, padding: '10px 16px' }}>
                <strong>{display(liq.de)}</strong> tiene que transferirle <span style={{ color: '#10b981', fontWeight: 'bold' }}>{formatMoney(liq.monto)}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="table-container">
        {loading ? (
          <div style={{ padding: 24, color: '#fff' }}>Cargando detalles...</div>
        ) : (
          <table>
            <thead>
              <tr>
                <th>Fecha</th>
                <th>Concepto</th>
                <th>Monto Total Ticket</th>
                <th>Involucrados</th>
                <th>Su Parte (Lo que paga de este ticket)</th>
              </tr>
            </thead>
            <tbody>
              {gastosFiltrados.length === 0 ? (
                <tr><td colSpan="5" style={{ textAlign: 'center', color: '#94a3b8' }}>No hay consumos.</td></tr>
              ) : (
                gastosFiltrados.map(g => (
                  <tr key={g.id}>
                    <td>{g.fecha}</td>
                    <td>
                      {g.concepto} 
                      {(Array.isArray(g.pagado_por) ? g.pagado_por.includes(persona) : g.pagado_por === persona) && 
                        <span style={{fontSize: 10, color: '#10b981', marginLeft: 8}}>(Pagó)</span>
                      }
                    </td>
                    <td style={{ color: '#94a3b8' }}>{formatMoney(g.monto)}</td>
                    <td>
                      <div style={{ display: 'flex', gap: '4px', flexWrap: 'wrap' }}>
                        {g.inv.map(i => <span key={i} className={`badge ${i.toLowerCase()}`} style={{fontSize: 10}}>{i}</span>)}
                      </div>
                    </td>
                    <td style={{ fontWeight: 600, color: '#e2e8f0' }}>{formatMoney(g.suCuota)}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        )}
      </div>
    </div>
  )
}
