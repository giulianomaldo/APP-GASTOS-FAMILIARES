import { useEffect, useMemo, useRef, useState } from 'react'
import {
  createGasto,
  deleteGasto,
  getConfiguracion,
  getGastos,
  previewGasto,
  updateGasto,
} from '../api'
import { formatMoney } from '../utils/formatMoney'

const CATEGORY_GROUPS = [
  { tipoBase: 'COMPRAS', label: 'Compras del hogar' },
  { tipoBase: 'SERVICIOS', label: 'Servicios' },
  { tipoBase: 'PRESTAMO_INFORMAL', label: 'Gastos informales / Préstamos' },
]

function localDate() {
  const now = new Date()
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
}

function moneyToCents(value) {
  const amount = Number(value)
  return Number.isFinite(amount) ? Math.round(amount * 100) : 0
}

function createBlankForm(members, categories) {
  const defaultCategory = categories.find(category => category.tipoBase !== 'PRESTAMO_INFORMAL') || categories[0]
  return {
    id: null,
    descripcion: '',
    monto: '',
    fecha: localDate(),
    categoriaId: defaultCategory?.id || '',
    pagadores: members[0] ? [{ integranteId: members[0].id, monto: '' }] : [],
    participantesIds: members.map(member => member.id),
    invitados: [],
    prestamistaId: members[0]?.id || '',
    beneficiarioId: members[1]?.id || members[0]?.id || '',
    aplicarAbsorcion: false,
  }
}

function makePayload(form, category) {
  if (!category || !form.fecha || !form.monto || moneyToCents(form.monto) <= 0) return null
  const isLoan = category.tipoBase === 'PRESTAMO_INFORMAL'
  const pagadores = isLoan
    ? (form.prestamistaId ? [{ integranteId: form.prestamistaId }] : [])
    : form.pagadores.map(payer => ({
      integranteId: payer.integranteId,
      ...(payer.monto !== '' ? { montoCentavos: moneyToCents(payer.monto) } : {}),
    }))
  if (pagadores.length === 0) return null

  const participantes = isLoan
    ? []
    : [
      ...form.participantesIds.map(integranteId => ({ tipo: 'integrante', integranteId })),
      ...form.invitados.filter(guest => guest.etiqueta.trim()).map(guest => {
        if (guest.modo === 'REGLA_GUARDADA') {
          return { tipo: 'invitado', etiqueta: guest.etiqueta.trim(), reglaInvitadoId: guest.reglaInvitadoId }
        }
        if (guest.modo === 'DIVIDIR') {
          return { tipo: 'invitado', etiqueta: guest.etiqueta.trim(), absorbePorIds: [] }
        }
        if (guest.modo === 'ABSORBE') {
          return { tipo: 'invitado', etiqueta: guest.etiqueta.trim(), absorbePorIds: guest.absorbePorIds }
        }
        return { tipo: 'invitado', etiqueta: guest.etiqueta.trim() }
      }),
    ]

  return {
    fecha: form.fecha,
    descripcion: form.descripcion.trim(),
    monto: Number(form.monto),
    categoriaId: category.id,
    tipoBase: category.tipoBase,
    pagadores,
    participantes,
    ...(isLoan ? {
      beneficiarioId: form.beneficiarioId,
      aplicarAbsorcion: form.aplicarAbsorcion,
    } : {}),
  }
}

function snapshotResponsibilities(expense) {
  const totals = new Map()
  for (const participant of expense?.participantesSnapshot || []) {
    if (participant.tipo === 'invitado') {
      for (const responsible of participant.responsables || []) {
        totals.set(responsible.integranteId, (totals.get(responsible.integranteId) || 0) + responsible.montoCentavos)
      }
    } else if (participant.responsableId) {
      totals.set(participant.responsableId, (totals.get(participant.responsableId) || 0) + participant.parteCentavos)
    }
  }
  return [...totals].map(([integranteId, montoCentavos]) => ({ integranteId, montoCentavos }))
}

export default function Gastos() {
  const [gastos, setGastos] = useState([])
  const [configuration, setConfiguration] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const [showModal, setShowModal] = useState(false)
  const [modalMode, setModalMode] = useState('create')
  const [form, setForm] = useState(null)
  const [preview, setPreview] = useState(null)
  const [previewError, setPreviewError] = useState('')
  const previewSequence = useRef(0)

  const integrantes = useMemo(
    () => (configuration?.integrantes || []).filter(member => member.activo !== false),
    [configuration]
  )
  const categories = useMemo(
    () => (configuration?.categorias || []).filter(category => category.activa !== false),
    [configuration]
  )
  const selectedCategory = (configuration?.categorias || []).find(category => category.id === form?.categoriaId)
  const isLoan = selectedCategory?.tipoBase === 'PRESTAMO_INFORMAL'

  const loadAll = async () => {
    try {
      setLoading(true)
      setError('')
      const [expenses, config] = await Promise.all([getGastos(), getConfiguracion()])
      setGastos(expenses)
      setConfiguration(config)
    } catch (loadError) {
      setError(loadError.message)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { loadAll() }, [])

  const payload = useMemo(
    () => form && makePayload(form, selectedCategory),
    [form, selectedCategory]
  )

  useEffect(() => {
    if (!showModal || !payload) {
      setPreview(null)
      setPreviewError('')
      return
    }
    const sequence = ++previewSequence.current
    const timeout = setTimeout(async () => {
      try {
        const result = await previewGasto(payload)
        if (sequence === previewSequence.current) {
          setPreview(result)
          setPreviewError('')
        }
      } catch (previewRequestError) {
        if (sequence === previewSequence.current) {
          setPreview(null)
          setPreviewError(previewRequestError.message)
        }
      }
    }, 350)
    return () => clearTimeout(timeout)
  }, [showModal, payload])

  const updateForm = changes => {
    setForm(current => ({ ...current, ...changes }))
    setPreview(null)
    setPreviewError('')
    setError('')
  }

  const openCreate = () => {
    setModalMode('create')
    setForm(createBlankForm(integrantes, categories))
    setPreview(null)
    setError('')
    setShowModal(true)
  }

  const openEdit = gasto => {
    const members = configuration.integrantes || []
    const savedPayers = gasto.pagadores || []
    const participants = gasto.participantesSnapshot || []
    const guestEntries = participants.filter(participant => participant.tipo === 'invitado').map(participant => ({
      id: `${gasto.id}-${participant.etiqueta}-${Math.random()}`,
      etiqueta: participant.etiqueta || '',
      reglaInvitadoId: participant.reglaInvitadoId || '',
      modo: participant.reglaInvitadoId
        ? 'REGLA_GUARDADA'
        : participant.absorbePorIds?.length
          ? 'ABSORBE'
          : 'DIVIDIR',
      absorbePorIds: participant.absorbePorIds || [],
    }))
    const payerIds = savedPayers.map(payer => payer.integranteId)
    setModalMode('edit')
    setForm({
      id: gasto.id,
      descripcion: gasto.descripcion || gasto.concepto || '',
      monto: (gasto.montoTotalCentavos / 100).toFixed(2),
      fecha: gasto.fecha,
      categoriaId: gasto.categoriaId || '',
      pagadores: savedPayers.map(payer => ({
        integranteId: payer.integranteId,
        monto: (payer.montoCentavos / 100).toFixed(2),
      })),
      participantesIds: participants
        .filter(participant => participant.tipo === 'integrante')
        .map(participant => participant.integranteId),
      invitados: guestEntries,
      prestamistaId: payerIds[0] || members[0]?.id || '',
      beneficiarioId: gasto.beneficiarioId || participants.find(item => item.tipo === 'integrante')?.integranteId || '',
      aplicarAbsorcion: Boolean(gasto.aplicarAbsorcion),
    })
    setPreview(null)
    setError('')
    setShowModal(true)
  }

  const togglePayer = integranteId => {
    const selected = form.pagadores.some(payer => payer.integranteId === integranteId)
    updateForm({
      pagadores: selected
        ? form.pagadores.filter(payer => payer.integranteId !== integranteId)
        : [...form.pagadores, { integranteId, monto: '' }],
    })
  }

  const toggleParticipant = integranteId => {
    const selected = form.participantesIds.includes(integranteId)
    updateForm({
      participantesIds: selected
        ? form.participantesIds.filter(id => id !== integranteId)
        : [...form.participantesIds, integranteId],
    })
  }

  const addGuest = () => updateForm({
    invitados: [...form.invitados, {
      id: `guest-${Date.now()}-${Math.random()}`,
      etiqueta: '',
      modo: 'REGLA_PREDETERMINADA',
      reglaInvitadoId: '',
      absorbePorIds: [],
    }],
  })

  const updateGuest = (id, changes) => updateForm({
    invitados: form.invitados.map(guest => guest.id === id ? { ...guest, ...changes } : guest),
  })

  const removeGuest = id => updateForm({ invitados: form.invitados.filter(guest => guest.id !== id) })

  const handleSave = async event => {
    event.preventDefault()
    if (!payload) return setError('Completa los datos obligatorios del gasto.')
    if (!preview || previewError) return setError(previewError || 'Espera a que se complete la vista previa antes de guardar.')
    if (isLoan) {
      if (!form.prestamistaId || !form.beneficiarioId) return setError('Selecciona prestamista y beneficiario.')
      if (form.prestamistaId === form.beneficiarioId) return setError('Prestamista y beneficiario deben ser distintos.')
    } else {
      if (form.pagadores.length === 0) return setError('Selecciona quién pagó el gasto.')
      if (payload.participantes.length === 0) return setError('Selecciona al menos un integrante o invitado.')
      if (form.invitados.some(guest => guest.etiqueta.trim() && guest.modo === 'ABSORBE' && guest.absorbePorIds.length === 0)) {
        return setError('Selecciona quién absorbe la parte de cada invitado puntual.')
      }
      if (form.invitados.some(guest => guest.modo === 'REGLA_GUARDADA' && !guest.reglaInvitadoId)) {
        return setError('Selecciona una regla guardada para cada invitado.')
      }
    }

    const enteredAmounts = payload.pagadores
      .filter(payer => Number.isSafeInteger(payer.montoCentavos))
      .reduce((sum, payer) => sum + payer.montoCentavos, 0)
    if (enteredAmounts > moneyToCents(form.monto)) return setError('Los aportes informados superan el monto total.')
    if (payload.pagadores.every(payer => Number.isSafeInteger(payer.montoCentavos)) &&
      enteredAmounts !== moneyToCents(form.monto)) {
      return setError('Los aportes personalizados deben sumar exactamente el monto total.')
    }

    setSaving(true)
    setError('')
    try {
      if (modalMode === 'create') await createGasto(payload)
      else await updateGasto(form.id, payload)
      setShowModal(false)
      await loadAll()
    } catch (saveError) {
      setError(saveError.message)
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async gasto => {
    if (!window.confirm(`¿Eliminar el gasto "${gasto.descripcion || gasto.concepto}"?`)) return
    try {
      await deleteGasto(gasto.id)
      await loadAll()
    } catch (deleteError) {
      setError(deleteError.message)
    }
  }

  const memberName = id => configuration?.integrantes?.find(member => member.id === id)?.nombre || id
  const categoryName = id => configuration?.categorias?.find(category => category.id === id)?.nombre || 'Sin categoría'
  const previewDistribution = preview ? snapshotResponsibilities(preview.gasto) : []

  if (loading) return <div className="app-state">Cargando gastos…</div>
  if (error && !configuration) {
    return <div className="card"><h1 className="page-title">No se pudieron cargar los gastos</h1><p className="page-description">{error}</p><button className="btn" onClick={loadAll}>Reintentar</button></div>
  }

  return (
    <div>
      <div className="flex-row justify-between mb-4">
        <div>
          <h1 className="page-title">Gastos</h1>
          <p className="page-description">Registra gastos compartidos y préstamos entre integrantes.</p>
        </div>
        <button className="btn" onClick={openCreate} disabled={!categories.length || !integrantes.length}>Nuevo gasto</button>
      </div>

      {error && <div className="setup-error" role="alert">{error}</div>}
      {(!categories.length || !integrantes.length) && (
        <div className="card setup-empty">Configura integrantes y categorías activas en Ajustes antes de cargar gastos.</div>
      )}

      <div className="table-container">
        <table>
          <thead>
            <tr>
              <th>Fecha</th>
              <th>Descripción</th>
              <th>Categoría</th>
              <th>Monto</th>
              <th>Pagadores</th>
              <th>Participantes / Beneficiario</th>
              <th>Acciones</th>
            </tr>
          </thead>
          <tbody>
            {gastos.length === 0 ? (
              <tr><td colSpan="7" className="table-empty">Todavía no hay gastos registrados.</td></tr>
            ) : gastos.map(gasto => (
              <tr key={gasto.id}>
                <td>{gasto.fecha}</td>
                <td>{gasto.descripcion || gasto.concepto}</td>
                <td>{categoryName(gasto.categoriaId)}</td>
                <td className="table-money">{formatMoney(gasto.montoTotalCentavos / 100, configuration.configuracion.moneda)}</td>
                <td>{(gasto.pagadores || []).map(payer =>
                  `${memberName(payer.integranteId)} (${formatMoney(payer.montoCentavos / 100, configuration.configuracion.moneda)})`
                ).join(', ')}</td>
                <td>{(gasto.participantesSnapshot || []).map(participant =>
                  participant.tipo === 'invitado' ? participant.etiqueta : memberName(participant.integranteId)
                ).join(', ') || (gasto.beneficiarioId ? memberName(gasto.beneficiarioId) : '—')}</td>
                <td className="table-actions">
                  <button className="btn-icon" type="button" onClick={() => openEdit(gasto)}>Editar</button>
                  <button className="btn-icon danger-text" type="button" onClick={() => handleDelete(gasto)}>Eliminar</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {showModal && form && (
        <div className="modal-overlay">
          <div className="modal-content expense-modal">
            <div className="modal-header">
              <div>
                <h2 className="modal-title">{modalMode === 'create' ? 'Nuevo gasto' : 'Editar gasto'}</h2>
                <p className="setup-muted">Todos los importes se guardan en centavos para evitar redondeos.</p>
              </div>
              <button className="btn-icon" type="button" onClick={() => setShowModal(false)} aria-label="Cerrar">Cerrar</button>
            </div>
            <form onSubmit={handleSave}>
              <div className="expense-form-grid">
                <div className="form-group">
                  <label htmlFor="expense-category">Categoría</label>
                  <select
                    id="expense-category"
                    className="select"
                    required
                    value={form.categoriaId}
                    onChange={event => updateForm({ categoriaId: event.target.value })}
                  >
                    <option value="">Seleccionar categoría</option>
                    {CATEGORY_GROUPS.map(group => {
                      const options = (configuration.categorias || []).filter(category =>
                        category.tipoBase === group.tipoBase &&
                        (category.activa !== false || category.id === form.categoriaId)
                      )
                      return options.length > 0 ? (
                        <optgroup label={group.label} key={group.tipoBase}>
                          {options.map(category => (
                            <option key={category.id} value={category.id}>
                              {category.nombre}{category.activa === false ? ' (inactiva, histórica)' : ''}
                            </option>
                          ))}
                        </optgroup>
                      ) : null
                    })}
                  </select>
                </div>
                <div className="form-group">
                  <label htmlFor="expense-amount">Monto ({configuration.configuracion.moneda})</label>
                  <input
                    id="expense-amount"
                    className="input"
                    type="number"
                    min="0.01"
                    step="0.01"
                    required
                    value={form.monto}
                    onChange={event => updateForm({ monto: event.target.value })}
                  />
                </div>
                <div className="form-group">
                  <label htmlFor="expense-date">Fecha</label>
                  <input
                    id="expense-date"
                    className="input"
                    type="date"
                    required
                    value={form.fecha}
                    onChange={event => updateForm({ fecha: event.target.value })}
                  />
                </div>
                <div className="form-group">
                  <label htmlFor="expense-description">Descripción (opcional)</label>
                  <input
                    id="expense-description"
                    className="input"
                    value={form.descripcion}
                    onChange={event => updateForm({ descripcion: event.target.value })}
                    placeholder="Detalle del gasto"
                  />
                </div>
              </div>

              {isLoan ? (
                <section className="expense-form-section">
                  <h3>Préstamo informal 1 a 1</h3>
                  <div className="expense-form-grid">
                    <div className="form-group">
                      <label htmlFor="loan-lender">Quién presta</label>
                      <select id="loan-lender" className="select" value={form.prestamistaId} onChange={event => updateForm({ prestamistaId: event.target.value })}>
                        {integrantes.map(member => <option key={member.id} value={member.id}>{member.nombre}</option>)}
                      </select>
                    </div>
                    <div className="form-group">
                      <label htmlFor="loan-borrower">A quién se le presta</label>
                      <select id="loan-borrower" className="select" value={form.beneficiarioId} onChange={event => updateForm({ beneficiarioId: event.target.value })}>
                        {integrantes.map(member => <option key={member.id} value={member.id}>{member.nombre}</option>)}
                      </select>
                    </div>
                  </div>
                  <label className="setup-check-option">
                    <input type="checkbox" checked={form.aplicarAbsorcion} onChange={event => updateForm({ aplicarAbsorcion: event.target.checked })} />
                    Aplicar la absorción permanente para este préstamo
                  </label>
                </section>
              ) : (
                <>
                  <section className="expense-form-section">
                    <h3>Quién pagó</h3>
                    <p className="setup-muted">Selecciona uno o varios. Deja los aportes vacíos para repartir el monto en partes iguales.</p>
                    <div className="expense-person-list">
                      {integrantes.map(member => {
                        const payer = form.pagadores.find(item => item.integranteId === member.id)
                        return (
                          <div className="expense-person-row" key={member.id}>
                            <label className="setup-check-option">
                              <input type="checkbox" checked={Boolean(payer)} onChange={() => togglePayer(member.id)} />
                              {member.nombre}
                            </label>
                            {payer && (
                              <input
                                className="input expense-contribution"
                                type="number"
                                min="0"
                                step="0.01"
                                placeholder="Aporte opcional"
                                aria-label={`Aporte de ${member.nombre}`}
                                value={payer.monto}
                                onChange={event => updateForm({
                                  pagadores: form.pagadores.map(item =>
                                    item.integranteId === member.id ? { ...item, monto: event.target.value } : item
                                  ),
                                })}
                              />
                            )}
                          </div>
                        )
                      })}
                    </div>
                  </section>

                  <section className="expense-form-section">
                    <h3>Integrantes participantes</h3>
                    <div className="expense-person-list">
                      {integrantes.map(member => (
                        <label className="setup-check-option" key={member.id}>
                          <input
                            type="checkbox"
                            checked={form.participantesIds.includes(member.id)}
                            onChange={() => toggleParticipant(member.id)}
                          />
                          {member.nombre}
                        </label>
                      ))}
                    </div>
                  </section>

                  <section className="expense-form-section">
                    <div className="setup-section-heading">
                      <div>
                        <h3>Invitados</h3>
                        <p className="setup-muted">Agrega una regla reutilizable o define quién absorbe esta visita.</p>
                      </div>
                      <button className="btn btn-secondary" type="button" onClick={addGuest}>Agregar invitado</button>
                    </div>
                    {form.invitados.map(guest => (
                      <div className="expense-guest-row" key={guest.id}>
                        <div className="form-group">
                          <label>Nombre o etiqueta</label>
                          <input className="input" value={guest.etiqueta} onChange={event => updateGuest(guest.id, { etiqueta: event.target.value })} placeholder="Invitado" />
                        </div>
                        <div className="form-group">
                          <label>Regla aplicada</label>
                          <select
                            className="select"
                            value={guest.modo}
                            onChange={event => updateGuest(guest.id, { modo: event.target.value, reglaInvitadoId: '', absorbePorIds: [] })}
                          >
                            <option value="REGLA_PREDETERMINADA">Regla predeterminada</option>
                            <option value="DIVIDIR">Dividir entre presentes</option>
                            <option value="ABSORBE">Responsable(s) puntual(es)</option>
                            {(configuration.reglasInvitado || []).length > 0 && (
                              <option value="REGLA_GUARDADA">Usar regla guardada</option>
                            )}
                          </select>
                        </div>
                        {guest.modo === 'REGLA_GUARDADA' && (
                          <div className="form-group">
                            <label>Regla guardada</label>
                            <select className="select" value={guest.reglaInvitadoId} onChange={event => updateGuest(guest.id, { reglaInvitadoId: event.target.value })}>
                              <option value="">Seleccionar regla</option>
                              {(configuration.reglasInvitado || []).map(rule => <option key={rule.id} value={rule.id}>{rule.etiqueta}</option>)}
                            </select>
                          </div>
                        )}
                        {guest.modo === 'ABSORBE' && (
                          <div className="expense-guest-absorbers">
                            <span className="setup-row-label">Quién absorbe</span>
                            {integrantes.map(member => (
                              <label className="setup-check-option" key={member.id}>
                                <input
                                  type="checkbox"
                                  checked={guest.absorbePorIds.includes(member.id)}
                                  onChange={() => updateGuest(guest.id, {
                                    absorbePorIds: guest.absorbePorIds.includes(member.id)
                                      ? guest.absorbePorIds.filter(id => id !== member.id)
                                      : [...guest.absorbePorIds, member.id],
                                  })}
                                />
                                {member.nombre}
                              </label>
                            ))}
                          </div>
                        )}
                        <button className="btn-icon danger-text" type="button" onClick={() => removeGuest(guest.id)}>Quitar</button>
                      </div>
                    ))}
                  </section>
                </>
              )}

              {previewDistribution.length > 0 && (
                <section className="expense-preview">
                  <h3>Vista previa de las partes</h3>
                  <ul>
                    {previewDistribution.map(item => (
                      <li key={item.integranteId}>
                        <span>{memberName(item.integranteId)}</span>
                        <strong>{formatMoney(item.montoCentavos / 100, configuration.configuracion.moneda)}</strong>
                      </li>
                    ))}
                  </ul>
                </section>
              )}
              {previewError && <p className="setup-inline-error">{previewError}</p>}
              {error && <div className="setup-error" role="alert">{error}</div>}
              <div className="modal-actions">
                <button className="btn btn-secondary" type="button" disabled={saving} onClick={() => setShowModal(false)}>Cancelar</button>
                <button className="btn" type="submit" disabled={saving || Boolean(payload && (!preview || previewError))}>
                  {saving ? 'Guardando…' : 'Guardar gasto'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
