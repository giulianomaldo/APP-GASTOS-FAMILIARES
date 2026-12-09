import { useState, useEffect } from 'react'
import { getGastos, createGasto, deleteGasto, updateGasto, getIntegrantes, addIntegrante } from '../api'

export default function Gastos() {
  const [gastos, setGastos] = useState([])
  const [integrantes, setIntegrantes] = useState([])
  const [loading, setLoading] = useState(true)

  // Estado del modal de gastos
  const [showModal, setShowModal] = useState(false)
  const [modalMode, setModalMode] = useState('create') // 'create' | 'edit'
  
  // Formulario de gastos
  const [form, setForm] = useState({ 
    id: null, 
    concepto: '', 
    monto: '', 
    pagado_por: ['STEV'], 
    fecha: '',
    involucrados: [] 
  })

  // Estado del modal de transferencias
  const [showTransferModal, setShowTransferModal] = useState(false)
  const [transferForm, setTransferForm] = useState({
    from: 'STEV',
    to: 'LULUSA',
    monto: '',
    fecha: ''
  })

  // Añadir Invitado
  const [nuevoInvitado, setNuevoInvitado] = useState('')

  useEffect(() => {
    loadAll()
  }, [])

  const loadAll = async () => {
    try {
      setLoading(true)
      const [gastosData, integrantesData] = await Promise.all([getGastos(), getIntegrantes()])
      setGastos(gastosData)
      setIntegrantes(integrantesData)
    } catch (err) {
      alert(err.message)
    } finally {
      setLoading(false)
    }
  }

  const openCreate = () => {
    setModalMode('create')
    setForm({ 
      id: null, 
      concepto: '', 
      monto: '', 
      pagado_por: ['STEV'], 
      fecha: new Date().toISOString().slice(0,10),
      involucrados: integrantes
    })
    setShowModal(true)
  }

  const openEdit = (gasto) => {
    setModalMode('edit')
    setForm({ 
      ...gasto,
      pagado_por: Array.isArray(gasto.pagado_por) ? gasto.pagado_por : [gasto.pagado_por],
      involucrados: gasto.involucrados || integrantes 
    })
    setShowModal(true)
  }

  const openTransfer = () => {
    setTransferForm({
      from: integrantes[0] || 'STEV',
      to: integrantes[1] || 'LULUSA',
      monto: '',
      fecha: new Date().toISOString().slice(0,10)
    })
    setShowTransferModal(true)
  }

  const handleInvolucradoChange = (nombre) => {
    setForm(prev => {
      const inv = [...prev.involucrados]
      if (inv.includes(nombre)) return { ...prev, involucrados: inv.filter(n => n !== nombre) }
      inv.push(nombre)
      return { ...prev, involucrados: inv }
    })
  }

  const handlePagadoPorChange = (nombre) => {
    setForm(prev => {
      const pag = [...prev.pagado_por]
      if (pag.includes(nombre)) return { ...prev, pagado_por: pag.filter(n => n !== nombre) }
      pag.push(nombre)
      return { ...prev, pagado_por: pag }
    })
  }

  const handleSave = async (e) => {
    e.preventDefault()
    if (form.involucrados.length === 0) return alert('Debes seleccionar al menos un involucrado.')
    if (form.pagado_por.length === 0) return alert('Debes seleccionar al menos alguien que pagó.')
    
    try {
      const payload = {
        concepto: form.concepto,
        monto: parseFloat(form.monto),
        pagado_por: form.pagado_por,
        fecha: form.fecha,
        involucrados: form.involucrados
      }
      if (modalMode === 'create') {
        await createGasto(payload)
      } else {
        await updateGasto(form.id, payload)
      }
      setShowModal(false)
      loadAll()
    } catch (err) {
      alert(err.message)
    }
  }

  const handleTransferSubmit = async (e) => {
    e.preventDefault()
    if (transferForm.from === transferForm.to) return alert('El emisor y receptor no pueden ser el mismo.')
    
    try {
      const payload = {
        concepto: '💸 Transferencia / Devolución',
        monto: parseFloat(transferForm.monto),
        pagado_por: [transferForm.from],
        fecha: transferForm.fecha,
        involucrados: [transferForm.to]
      }
      await createGasto(payload)
      setShowTransferModal(false)
      loadAll()
    } catch (err) {
      alert(err.message)
    }
  }

  const handleAddInvitado = async () => {
    if (!nuevoInvitado.trim()) return
    try {
      const res = await addIntegrante(nuevoInvitado.trim())
      if (res.added) {
        setNuevoInvitado('')
        const updated = await getIntegrantes()
        setIntegrantes(updated)
        // Auto-check the new person if we are in the create form
        setForm(prev => ({
          ...prev,
          involucrados: [...prev.involucrados, nuevoInvitado.trim().toUpperCase()]
        }))
      } else {
        alert('Esa persona ya existe.')
      }
    } catch (err) {
      alert(err.message)
    }
  }

  const handleDelete = async (id) => {
    if (!confirm('¿Estás seguro de que quieres eliminar este gasto?')) return
    try {
      await deleteGasto(id)
      loadAll()
    } catch (err) {
      alert(err.message)
    }
  }

  const formatMoney = (val) => new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS' }).format(val)
  
  const renderBadges = (lista) => {
    const arr = Array.isArray(lista) ? lista : [lista]
    if (arr.length === integrantes.length) return <span style={{color: '#94a3b8'}}>Todos</span>
    return (
      <div style={{ display: 'flex', gap: '4px', flexWrap: 'wrap' }}>
        {arr.map(i => <span key={i} className={`badge ${i.toLowerCase()}`} style={{fontSize: 10}}>{i}</span>)}
      </div>
    )
  }

  const payerOptions = integrantes.filter(i => i !== 'MAXIMO')

  return (
    <div>
      <div className="flex-row justify-between mb-4">
        <div>
          <h1 className="page-title">Control de Gastos</h1>
          <p className="page-description">Registra los tickets o salda deudas pendientes.</p>
        </div>
        <div style={{ display: 'flex', gap: '12px' }}>
          <button className="btn" onClick={openTransfer} style={{ background: '#059669', borderColor: '#059669' }}>
            💸 Saldar Deuda / Transferir
          </button>
          <button className="btn" onClick={openCreate}>+ Nuevo Gasto</button>
        </div>
      </div>

      <div className="table-container">
        {loading ? (
          <div style={{ padding: 24, color: '#fff' }}>Cargando gastos...</div>
        ) : (
          <table>
            <thead>
              <tr>
                <th>Fecha</th>
                <th>Concepto</th>
                <th>Monto</th>
                <th>Pagado Por</th>
                <th>Aplica A</th>
                <th style={{ textAlign: 'right' }}>Acciones</th>
              </tr>
            </thead>
            <tbody>
              {gastos.length === 0 ? (
                <tr><td colSpan="6" style={{ textAlign: 'center', color: '#94a3b8' }}>No hay gastos registrados</td></tr>
              ) : (
                gastos.map(g => {
                  const isTransfer = g.concepto.includes('Transferencia')
                  return (
                    <tr key={g.id} style={{ background: isTransfer ? 'rgba(16, 185, 129, 0.05)' : 'transparent' }}>
                      <td>{g.fecha}</td>
                      <td style={{ color: isTransfer ? '#10b981' : '#f8fafc' }}>{g.concepto}</td>
                      <td style={{ fontWeight: 600 }}>{formatMoney(g.monto)}</td>
                      <td>{renderBadges(g.pagado_por)}</td>
                      <td>{renderBadges(g.involucrados)}</td>
                      <td style={{ textAlign: 'right' }}>
                        {!isTransfer && <button className="btn-icon" onClick={() => openEdit(g)} title="Editar">✏️</button>}
                        <button className="btn-icon" onClick={() => handleDelete(g.id)} title="Eliminar" style={{ marginLeft: 8 }}>🗑️</button>
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        )}
      </div>

      {showModal && (
        <div className="modal-overlay">
          <div className="modal-content" style={{ maxWidth: 550, maxHeight: '90vh', overflowY: 'auto' }}>
            <div className="modal-header">
              <h2 className="modal-title">{modalMode === 'create' ? 'Nuevo Gasto' : 'Editar Gasto'}</h2>
              <button className="btn-icon" onClick={() => setShowModal(false)}>✕</button>
            </div>
            
            <form onSubmit={handleSave}>
              <div className="flex-row">
                <div className="form-group" style={{ flex: 1.5 }}>
                  <label>Concepto</label>
                  <input 
                    className="input" 
                    required 
                    value={form.concepto} 
                    onChange={e => setForm({...form, concepto: e.target.value})} 
                    placeholder="Ej: Supermercado"
                  />
                </div>
                
                <div className="form-group" style={{ flex: 1 }}>
                  <label>Monto</label>
                  <input 
                    className="input" 
                    type="number" 
                    step="0.01" 
                    min="0"
                    required 
                    value={form.monto} 
                    onChange={e => setForm({...form, monto: e.target.value})} 
                    placeholder="Ej: 15000"
                  />
                </div>
              </div>

              <div className="flex-row">
                <div className="form-group" style={{ flex: 1 }}>
                  <label>Fecha</label>
                  <input 
                    className="input" 
                    type="date" 
                    required 
                    value={form.fecha} 
                    onChange={e => setForm({...form, fecha: e.target.value})} 
                  />
                </div>
              </div>

              <div className="form-group" style={{ marginTop: '16px', background: 'rgba(59, 130, 246, 0.05)', padding: '12px', borderRadius: '8px' }}>
                <label>Pagado por (Dinero dividido en partes iguales si marcas varios):</label>
                <div style={{ display: 'flex', gap: '16px', marginTop: '8px', flexWrap: 'wrap' }}>
                  {payerOptions.map(nombre => (
                    <label key={nombre} style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', color: '#e2e8f0' }}>
                      <input 
                        type="checkbox" 
                        checked={form.pagado_por.includes(nombre)}
                        onChange={() => handlePagadoPorChange(nombre)}
                        style={{ width: '16px', height: '16px', accentColor: '#3b82f6' }}
                      />
                      {nombre === 'LULUSA' ? 'Luana' : (nombre === 'STEV' ? 'Steve' : nombre)}
                    </label>
                  ))}
                </div>
              </div>

              <div className="form-group" style={{ marginTop: '16px', background: 'rgba(16, 185, 129, 0.05)', padding: '12px', borderRadius: '8px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                  <label>Involucrados (Quiénes consumieron):</label>
                  <div style={{ display: 'flex', gap: '8px' }}>
                    <input 
                      type="text" 
                      className="input" 
                      placeholder="Nombre..." 
                      value={nuevoInvitado} 
                      onChange={e => setNuevoInvitado(e.target.value)}
                      style={{ padding: '4px 8px', width: '100px', fontSize: '12px' }}
                    />
                    <button type="button" className="btn" onClick={handleAddInvitado} style={{ padding: '4px 8px', fontSize: '12px' }}>+ Invitado</button>
                  </div>
                </div>
                <div style={{ display: 'flex', gap: '16px', marginTop: '12px', flexWrap: 'wrap' }}>
                  {integrantes.map(nombre => (
                    <label key={nombre} style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', color: '#e2e8f0' }}>
                      <input 
                        type="checkbox" 
                        checked={form.involucrados.includes(nombre)}
                        onChange={() => handleInvolucradoChange(nombre)}
                        style={{ width: '16px', height: '16px', accentColor: '#10b981' }}
                      />
                      {nombre === 'LULUSA' ? 'Luana' : (nombre === 'STEV' ? 'Steve' : (nombre === 'MAXIMO' ? 'Máximo' : nombre))}
                    </label>
                  ))}
                </div>
                <small style={{ color: '#94a3b8', display: 'block', marginTop: '8px' }}>
                  El costo se divide entre los marcados. La parte de Máximo va a la cuenta de Noe.
                </small>
              </div>

              <div className="modal-actions" style={{ marginTop: '24px' }}>
                <button type="button" className="btn btn-danger" onClick={() => setShowModal(false)}>Cancelar</button>
                <button type="submit" className="btn">Guardar</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL TRANSFERENCIA */}
      {showTransferModal && (
        <div className="modal-overlay">
          <div className="modal-content" style={{ maxWidth: 450 }}>
            <div className="modal-header">
              <h2 className="modal-title" style={{ color: '#10b981' }}>💸 Saldar Deuda / Transferir</h2>
              <button className="btn-icon" onClick={() => setShowTransferModal(false)}>✕</button>
            </div>
            
            <form onSubmit={handleTransferSubmit}>
              <div className="form-group">
                <label>¿Quién envió el dinero?</label>
                <select className="select" value={transferForm.from} onChange={e => setTransferForm({...transferForm, from: e.target.value})}>
                  {payerOptions.map(i => <option key={i} value={i}>{i === 'LULUSA' ? 'Luana' : (i === 'STEV' ? 'Steve' : i)}</option>)}
                </select>
              </div>

              <div className="form-group">
                <label>¿Quién recibió el dinero?</label>
                <select className="select" value={transferForm.to} onChange={e => setTransferForm({...transferForm, to: e.target.value})}>
                  {payerOptions.map(i => <option key={i} value={i}>{i === 'LULUSA' ? 'Luana' : (i === 'STEV' ? 'Steve' : i)}</option>)}
                </select>
              </div>
              
              <div className="flex-row">
                <div className="form-group" style={{ flex: 1 }}>
                  <label>Monto ($)</label>
                  <input 
                    className="input" 
                    type="number" step="0.01" min="1" required 
                    value={transferForm.monto} 
                    onChange={e => setTransferForm({...transferForm, monto: e.target.value})} 
                  />
                </div>
                <div className="form-group" style={{ flex: 1 }}>
                  <label>Fecha</label>
                  <input 
                    className="input" type="date" required 
                    value={transferForm.fecha} 
                    onChange={e => setTransferForm({...transferForm, fecha: e.target.value})} 
                  />
                </div>
              </div>

              <div className="modal-actions" style={{ marginTop: '24px' }}>
                <button type="button" className="btn btn-danger" onClick={() => setShowTransferModal(false)}>Cancelar</button>
                <button type="submit" className="btn" style={{ background: '#059669', borderColor: '#059669' }}>Procesar Transferencia</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
