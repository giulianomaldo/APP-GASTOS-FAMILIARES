import { useEffect, useMemo, useRef, useState } from 'react'
import {
  createGasto,
  deleteGasto,
  getConfiguracion,
  getGastos,
  previewGasto,
  updateGasto,
} from '../api'
import ConfirmDialog from '../components/ConfirmDialog'
import { formatDate } from '../utils/formatDate'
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

export default function Gastos({ openRequest = 0, onRequestHandled }) {
  const [gastos, setGastos] = useState([])
  const [configuration, setConfiguration] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const [showModal, setShowModal] = useState(false)
  const [expenseToDelete, setExpenseToDelete] = useState(null)
  const [deletingExpense, setDeletingExpense] = useState(false)
  const [searchText, setSearchText] = useState('')
  const [personFilter, setPersonFilter] = useState('')
  const [categoryFilter, setCategoryFilter] = useState('')
  const [multiPayerMode, setMultiPayerMode] = useState(false)
  const [modalMode, setModalMode] = useState('create')
  const [form, setForm] = useState(null)
  const [preview, setPreview] = useState(null)
  const [previewError, setPreviewError] = useState('')
  const previewSequence = useRef(0)
  const handledOpenRequest = useRef(0)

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
    setMultiPayerMode(false)
    setPreview(null)
    setError('')
    setShowModal(true)
  }

  useEffect(() => {
    if (openRequest === 0) {
      handledOpenRequest.current = 0
      return
    }
    if (openRequest > handledOpenRequest.current && !loading && configuration) {
      handledOpenRequest.current = openRequest
      openCreate()
      onRequestHandled?.()
    }
  }, [openRequest, loading, configuration])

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
    setMultiPayerMode(savedPayers.length > 1)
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
    if (!multiPayerMode) {
      updateForm({ pagadores: [{ integranteId, monto: '' }] })
      return
    }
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

  const handleDelete = gasto => setExpenseToDelete(gasto)

  const confirmDeleteExpense = async () => {
    if (!expenseToDelete) return
    setDeletingExpense(true)
    try {
      await deleteGasto(expenseToDelete.id)
      setExpenseToDelete(null)
      await loadAll()
    } catch (deleteError) {
      setError(deleteError.message)
    } finally {
      setDeletingExpense(false)
    }
  }

  const memberName = id => configuration?.integrantes?.find(member => member.id === id)?.nombre || id
  const categoryName = id => configuration?.categorias?.find(category => category.id === id)?.nombre || 'Sin categoría'
  const previewDistribution = preview ? snapshotResponsibilities(preview.gasto) : []
  const currency = configuration?.configuracion?.moneda
  const filteredExpenses = gastos.filter(gasto => {
    const text = `${gasto.descripcion || gasto.concepto || ''} ${categoryName(gasto.categoriaId)}`
      .toLocaleLowerCase()
    const matchesText = text.includes(searchText.toLocaleLowerCase())
    const matchesPerson = !personFilter || (
      (gasto.pagadores || []).some(payer => payer.integranteId === personFilter) ||
      (gasto.participantesSnapshot || []).some(participant =>
        participant.integranteId === personFilter ||
        (participant.responsables || []).some(responsible => responsible.integranteId === personFilter)
      ) ||
      gasto.beneficiarioId === personFilter
    )
    const matchesCategory = !categoryFilter || gasto.categoriaId === categoryFilter
    return matchesText && matchesPerson && matchesCategory
  })

  const selectExpenseTab = tipoBase => {
    const firstCategory = categories.find(category =>
      category.tipoBase === tipoBase &&
      (category.activa !== false || category.id === form?.categoriaId)
    )
    if (firstCategory) updateForm({ categoriaId: firstCategory.id })
  }

  const getSaveDisabledReason = () => {
    if (saving) return 'Guardando el gasto…'
    if (!payload) return 'Completá el monto, la fecha y los datos principales.'
    if (!preview || previewError) return previewError || 'Preparando el resumen del reparto…'
    if (isLoan && (!form.prestamistaId || !form.beneficiarioId)) return 'Elegí quién prestó y a quién.'
    if (!isLoan && form.pagadores.length === 0) return 'Elegí quién pagó.'
    if (!isLoan && payload.participantes.length === 0) return 'Elegí quién participó o agregó invitados.'
    return ''
  }
  const saveDisabledReason = form ? getSaveDisabledReason() : ''

  if (loading) return <div className="app-state">Cargando gastos…</div>
  if (error && !configuration) {
    return <div className="card"><h1 className="page-title">No se pudieron cargar los gastos</h1><p className="page-description">{error}</p><button className="btn" onClick={loadAll}>Reintentar</button></div>
  }

  return (
    <div className="expenses-page">
      <div className="expense-page-header">
        <div>
          <h1 className="page-title">Gastos del hogar</h1>
          <p className="page-description">Anotá quién pagó y cómo se comparte cada gasto.</p>
        </div>
        <button className="btn" onClick={openCreate} disabled={!categories.length || !integrantes.length}>+ Nuevo gasto</button>
      </div>

      {error && <div className="setup-error" role="alert">{error}</div>}
      {(!categories.length || !integrantes.length) && (
        <div className="card setup-empty">Configura integrantes y categorías activas en Ajustes antes de cargar gastos.</div>
      )}

      <div className="expense-filters">
        <div className="expense-search">
          <span aria-hidden="true">⌕</span>
          <input
            className="input"
            value={searchText}
            onChange={event => setSearchText(event.target.value)}
            placeholder="Buscar descripción o categoría"
          />
        </div>
        <select className="select" value={personFilter} onChange={event => setPersonFilter(event.target.value)} aria-label="Filtrar por persona">
          <option value="">Todas las personas</option>
          {configuration?.integrantes?.map(member => (
            <option key={member.id} value={member.id}>
              {member.nombre}{member.activo === false ? ' · Anterior' : ''}
            </option>
          ))}
        </select>
        <select className="select" value={categoryFilter} onChange={event => setCategoryFilter(event.target.value)} aria-label="Filtrar por categoría">
          <option value="">Todas las categorías</option>
          {categories.map(category => <option key={category.id} value={category.id}>{category.nombre}</option>)}
        </select>
      </div>

      <section className="expense-list" aria-label="Listado de gastos">
        {gastos.length === 0 ? (
          <div className="expense-empty">
            <span className="expense-empty-icon">＋</span>
            <h2>Todavía no hay gastos</h2>
            <p>Cuando registren el primer gasto, aparecerá aquí.</p>
            <button className="btn" onClick={openCreate} disabled={!categories.length || !integrantes.length}>Cargar el primer gasto</button>
          </div>
        ) : filteredExpenses.length === 0 ? (
          <div className="expense-empty compact">
            <h2>No encontramos gastos con esos filtros</h2>
            <button className="btn btn-secondary" type="button" onClick={() => { setSearchText(''); setPersonFilter(''); setCategoryFilter('') }}>Limpiar filtros</button>
          </div>
        ) : filteredExpenses.map(gasto => {
          const payerNames = (gasto.pagadores || []).map(payer => memberName(payer.integranteId)).join(' + ')
          const category = configuration.categorias?.find(item => item.id === gasto.categoriaId)
          return (
            <article className="expense-card" key={gasto.id}>
              <div className="expense-card-main">
                <span className="expense-category-icon" aria-hidden="true">
                  {category?.tipoBase === 'SERVICIOS' ? '⌁' : category?.tipoBase === 'PRESTAMO_INFORMAL' ? '→' : '□'}
                </span>
                <div>
                  <h2>{gasto.descripcion || gasto.concepto || categoryName(gasto.categoriaId)}</h2>
                  <p>{categoryName(gasto.categoriaId)} · {formatDate(gasto.fecha)}</p>
                </div>
              </div>
              <div className="expense-card-payer">
                <span>Pagó</span>
                <strong>{payerNames || 'Sin informar'}</strong>
              </div>
              <div className="expense-card-amount">
                <strong>{formatMoney(gasto.montoTotalCentavos / 100, currency)}</strong>
              </div>
              <div className="table-actions">
                <button className="btn btn-secondary btn-small" type="button" onClick={() => openEdit(gasto)}>Editar</button>
                <button className="btn-icon danger-text" type="button" onClick={() => handleDelete(gasto)}>Eliminar</button>
              </div>
            </article>
          )
        })}
      </section>

      {showModal && form && (
        <div className="modal-overlay">
          <div className="modal-content expense-modal">
            <div className="modal-header">
              <div>
                <h2 className="modal-title">{modalMode === 'create' ? 'Nuevo gasto' : 'Editar gasto'}</h2>
                <p className="setup-muted">Completá los datos y mirá cómo quedó el reparto antes de guardar.</p>
              </div>
              <button className="btn-icon modal-close" type="button" onClick={() => setShowModal(false)} aria-label="Cerrar">✕</button>
            </div>
            <form className="expense-modal-form" onSubmit={handleSave}>
              <div className="expense-modal-body">
              <div className="expense-kind-tabs" role="tablist" aria-label="Tipo de gasto">
                {[
                  { tipoBase: 'COMPRAS', label: 'Compra común' },
                  { tipoBase: 'SERVICIOS', label: 'Servicio' },
                  { tipoBase: 'PRESTAMO_INFORMAL', label: 'Préstamo personal' },
                ].map(tab => (
                  <button
                    key={tab.tipoBase}
                    type="button"
                    role="tab"
                    aria-selected={selectedCategory?.tipoBase === tab.tipoBase}
                    className={selectedCategory?.tipoBase === tab.tipoBase ? 'active' : ''}
                    onClick={() => selectExpenseTab(tab.tipoBase)}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              <div className="expense-category-chips" aria-label="Categoría">
                {categories.filter(category =>
                  category.tipoBase === selectedCategory?.tipoBase &&
                  (category.activa !== false || category.id === form.categoriaId)
                ).map(category => (
                  <button
                    type="button"
                    key={category.id}
                    className={`category-chip${form.categoriaId === category.id ? ' selected' : ''}`}
                    onClick={() => updateForm({ categoriaId: category.id })}
                  >
                    {category.nombre}
                  </button>
                ))}
              </div>

              <div className="expense-primary-fields">
                <div className="expense-amount-field">
                  <label htmlFor="expense-amount">Monto</label>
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
                  <div className="expense-date-control">
                    <input
                      id="expense-date"
                      className="input"
                      type="date"
                      required
                      value={form.fecha}
                      onChange={event => updateForm({ fecha: event.target.value })}
                    />
                    <button type="button" className="btn btn-secondary btn-small" onClick={() => updateForm({ fecha: localDate() })}>Hoy</button>
                  </div>
                </div>
                <div className="form-group">
                  <label htmlFor="expense-description">Descripción (opcional)</label>
                  <input
                    id="expense-description"
                    className="input"
                    value={form.descripcion}
                    onChange={event => updateForm({ descripcion: event.target.value })}
                    placeholder={
                      isLoan ? 'Ej.: Dinero para una prenda'
                        : selectedCategory?.tipoBase === 'SERVICIOS' ? 'Ej.: Pago mensual de internet'
                          : 'Ej.: Compra del supermercado'
                    }
                  />
                </div>
              </div>

              {isLoan ? (
                <section className="expense-form-section">
                  <h3>Préstamo personal</h3>
                  <div className="loan-direction">
                    <div className="loan-person-block">
                      <label htmlFor="loan-lender">¿Quién prestó?</label>
                      <select id="loan-lender" className="select" value={form.prestamistaId} onChange={event => updateForm({ prestamistaId: event.target.value })}>
                        {integrantes.map(member => <option key={member.id} value={member.id}>{member.nombre}</option>)}
                      </select>
                    </div>
                    <span className="loan-arrow" aria-hidden="true">→</span>
                    <div className="loan-person-block">
                      <label htmlFor="loan-borrower">¿A quién?</label>
                      <select id="loan-borrower" className="select" value={form.beneficiarioId} onChange={event => updateForm({ beneficiarioId: event.target.value })}>
                        {integrantes.map(member => <option key={member.id} value={member.id}>{member.nombre}</option>)}
                      </select>
                    </div>
                  </div>
                  <label className="setup-check-option">
                    <input type="checkbox" checked={form.aplicarAbsorcion} onChange={event => updateForm({ aplicarAbsorcion: event.target.checked })} />
                    Usar la regla de reparto de esta casa para este préstamo
                  </label>
                </section>
              ) : (
                <>
                  <section className="expense-form-section">
                    <div className="expense-section-heading">
                      <h3>¿Quién pagó?</h3>
                      <button
                        type="button"
                        className="btn btn-secondary btn-small"
                        onClick={() => {
                          if (multiPayerMode) {
                            setMultiPayerMode(false)
                            updateForm({
                              pagadores: form.pagadores.length
                                ? [{ integranteId: form.pagadores[0].integranteId, monto: '' }]
                                : [],
                            })
                          } else {
                            setMultiPayerMode(true)
                          }
                        }}
                      >
                        {multiPayerMode ? 'Usar una sola persona' : '+ Pagaron entre varios'}
                      </button>
                    </div>
                    <div className="person-pill-list">
                      {integrantes.map(member => {
                        const payer = form.pagadores.find(item => item.integranteId === member.id)
                        return (
                          <button
                            type="button"
                            key={member.id}
                            className={`person-pill payer-pill${payer ? ' selected' : ''}`}
                            aria-pressed={Boolean(payer)}
                            onClick={() => togglePayer(member.id)}
                          >
                            <span className="person-avatar">{member.nombre.trim().charAt(0).toLocaleUpperCase()}</span>
                            <span>{member.nombre}</span>
                          </button>
                        )
                      })}
                    </div>
                    {multiPayerMode && (
                      <div className="payer-amount-list">
                        {form.pagadores.map(payer => (
                          <div className="payer-amount-row" key={payer.integranteId}>
                            <strong>{memberName(payer.integranteId)}</strong>
                            <input
                              className="input"
                              type="number"
                              min="0"
                              step="0.01"
                              placeholder="Monto aportado"
                              aria-label={`Aporte de ${memberName(payer.integranteId)}`}
                              value={payer.monto}
                              onChange={event => updateForm({
                                pagadores: form.pagadores.map(item =>
                                  item.integranteId === payer.integranteId ? { ...item, monto: event.target.value } : item
                                ),
                              })}
                            />
                          </div>
                        ))}
                        {(() => {
                          const total = moneyToCents(form.monto)
                          const customPayers = form.pagadores.filter(payer => payer.monto !== '')
                          if (customPayers.length === 0) {
                            return (
                              <p className="payer-status complete">
                                Sin montos escritos, se dividirá por partes iguales.
                              </p>
                            )
                          }
                          const entered = customPayers.reduce((sum, payer) => sum + moneyToCents(payer.monto), 0)
                          const remaining = total - entered
                          return (
                            <p className={remaining === 0 ? 'payer-status complete' : 'payer-status'}>
                              {remaining === 0 ? 'Los aportes ya llegan al total.' : remaining > 0
                                ? `Faltan ${formatMoney(remaining / 100, currency)} para completar el monto.`
                                : `Hay ${formatMoney(Math.abs(remaining) / 100, currency)} de más en los aportes.`}
                            </p>
                          )
                        })()}
                      </div>
                    )}
                  </section>

                  <section className="expense-form-section">
                    <div className="expense-section-heading">
                      <h3>¿Entre quiénes se divide?</h3>
                      <button
                        type="button"
                        className="btn btn-secondary btn-small"
                        onClick={() => updateForm({
                          participantesIds: form.participantesIds.length === integrantes.length ? [] : integrantes.map(member => member.id),
                        })}
                      >
                        {form.participantesIds.length === integrantes.length ? 'Nadie' : 'Todos'}
                      </button>
                    </div>
                    <div className="person-pill-list participant-pills">
                      {integrantes.map(member => (
                        <button
                          type="button"
                          key={member.id}
                          className={`person-pill${form.participantesIds.includes(member.id) ? ' selected' : ''}`}
                          aria-pressed={form.participantesIds.includes(member.id)}
                          onClick={() => toggleParticipant(member.id)}
                        >
                          <span className="person-avatar">{member.nombre.trim().charAt(0).toLocaleUpperCase()}</span>
                          <span>
                            {member.nombre}
                            <small>
                              {(configuration.reglasAbsorcion || []).find(rule => rule.absorbidoId === member.id)
                                ? `cubre ${(configuration.integrantes || []).find(person => person.id === (configuration.reglasAbsorcion || []).find(rule => rule.absorbidoId === member.id)?.absorbeId)?.nombre || 'otra persona'}`
                                : ''}
                            </small>
                          </span>
                        </button>
                      ))}
                    </div>
                  </section>

                  <section className="expense-form-section">
                    <div className="setup-section-heading">
                      <div>
                        <h3>¿Hubo invitados?</h3>
                        <p className="setup-muted">Podés dividir su parte o elegir quién se hace cargo.</p>
                      </div>
                      <button className="btn btn-secondary" type="button" onClick={addGuest}>+ Otro invitado</button>
                    </div>
                    {(configuration.reglasInvitado || []).length > 0 && (
                      <div className="guest-rule-chips">
                        {(configuration.reglasInvitado || []).map(rule => (
                          <button
                            type="button"
                            key={rule.id}
                            className="category-chip"
                            onClick={() => updateForm({
                              invitados: [
                                ...form.invitados,
                                {
                                  id: `guest-${Date.now()}-${Math.random()}`,
                                  etiqueta: rule.etiqueta,
                                  modo: 'REGLA_GUARDADA',
                                  reglaInvitadoId: rule.id,
                                  absorbePorIds: [],
                                },
                              ],
                            })}
                          >
                            {rule.etiqueta}
                          </button>
                        ))}
                      </div>
                    )}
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
                            <option value="REGLA_PREDETERMINADA">Usar la opción de la casa</option>
                            <option value="DIVIDIR">Se divide entre quienes comieron</option>
                            <option value="ABSORBE">Alguien cubre su parte</option>
                            {(configuration.reglasInvitado || []).length > 0 && (
                              <option value="REGLA_GUARDADA">Usar una visita frecuente</option>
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
                  <h3>Así queda el reparto</h3>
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
              </div>
              <div className="expense-modal-footer">
                {error && <div className="setup-error" role="alert">{error}</div>}
                {saveDisabledReason && <span className="expense-save-reason">{saveDisabledReason}</span>}
                <div className="modal-actions">
                  <button className="btn btn-secondary" type="button" disabled={saving} onClick={() => setShowModal(false)}>Cancelar</button>
                  <button className="btn" type="submit" disabled={saving || Boolean(saveDisabledReason)}>
                    {saving ? 'Guardando…' : 'Guardar gasto'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
      <ConfirmDialog
        open={Boolean(expenseToDelete)}
        title="¿Quitar este gasto?"
        message={`${expenseToDelete?.descripcion || expenseToDelete?.concepto ? `“${expenseToDelete.descripcion || expenseToDelete.concepto}”` : 'Este gasto'} se quitará de la lista y se actualizarán las cuentas.`}
        confirmLabel="Quitar gasto"
        danger
        busy={deletingExpense}
        onConfirm={confirmDeleteExpense}
        onCancel={() => setExpenseToDelete(null)}
      />
    </div>
  )
}
