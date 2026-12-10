import { useEffect, useMemo, useState } from 'react'
import { getConfiguracion, getGastos, getPagos, getSaldos } from '../api'
import { formatDate } from '../utils/formatDate'
import { formatMoney } from '../utils/formatMoney'

function responsibilityAmounts(expense) {
  const amounts = new Map()
  for (const participant of expense.participantesSnapshot || []) {
    if (participant.tipo === 'invitado') {
      for (const responsible of participant.responsables || []) {
        amounts.set(responsible.integranteId, (amounts.get(responsible.integranteId) || 0) + responsible.montoCentavos)
      }
    } else if (participant.responsableId) {
      amounts.set(participant.responsableId, (amounts.get(participant.responsableId) || 0) + participant.parteCentavos)
    }
  }
  return amounts
}

export default function DetallePersona() {
  const [configuration, setConfiguration] = useState(null)
  const [expenses, setExpenses] = useState([])
  const [payments, setPayments] = useState([])
  const [balances, setBalances] = useState(null)
  const [personId, setPersonId] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let cancelled = false
    Promise.all([getConfiguracion(), getGastos(), getPagos(), getSaldos()])
      .then(([config, expenseRows, paymentRows, balanceData]) => {
        if (cancelled) return
        setConfiguration(config)
        setExpenses(expenseRows)
        setPayments(paymentRows)
        setBalances(balanceData)
        setPersonId(current => current || config.integrantes.find(member => member.activo !== false)?.id || config.integrantes[0]?.id || '')
      })
      .catch(loadError => {
        if (!cancelled) setError(loadError.message)
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => { cancelled = true }
  }, [])

  const members = configuration?.integrantes || []
  const memberById = useMemo(() => new Map(members.map(member => [member.id, member])), [members])
  const currency = configuration?.configuracion?.moneda
  const format = amount => formatMoney(amount, currency)
  const memberName = id => memberById.get(id)?.nombre || id
  const debtRows = balances?.deudas || []
  const debtsOwed = debtRows.filter(debt => debt.deudorId === personId)
  const debtsOwing = debtRows.filter(debt => debt.acreedorId === personId)
  const totalPaid = expenses.reduce((sum, expense) => sum + (expense.pagadores || [])
    .filter(payer => payer.integranteId === personId)
    .reduce((payerSum, payer) => payerSum + payer.montoCentavos, 0), 0)
  const personalShare = expenses.reduce((sum, expense) => sum + (responsibilityAmounts(expense).get(personId) || 0), 0)

  const historyIds = useMemo(() => {
    const ids = new Set()
    for (const expense of expenses) {
      for (const payer of expense.pagadores || []) ids.add(payer.integranteId)
      for (const participant of expense.participantesSnapshot || []) {
        if (participant.integranteId) ids.add(participant.integranteId)
        if (participant.responsableId) ids.add(participant.responsableId)
        for (const responsible of participant.responsables || []) ids.add(responsible.integranteId)
      }
    }
    for (const debt of debtRows) {
      ids.add(debt.deudorId)
      ids.add(debt.acreedorId)
    }
    for (const payment of payments) {
      ids.add(payment.deudorId)
      ids.add(payment.acreedorId)
    }
    return ids
  }, [expenses, debtRows, payments])

  const selectableMembers = members.filter(member =>
    member.activo !== false || historyIds.has(member.id)
  )

  const relatedExpenses = expenses.filter(expense => {
    if ((expense.pagadores || []).some(payer => payer.integranteId === personId)) return true
    return (expense.participantesSnapshot || []).some(participant =>
      participant.integranteId === personId ||
      participant.responsableId === personId ||
      (participant.responsables || []).some(responsible => responsible.integranteId === personId)
    )
  })

  const absorbedMovements = expenses.flatMap(expense => (expense.participantesSnapshot || []).flatMap(participant => {
    if (participant.tipo === 'invitado') {
      if (!(participant.absorbePorIds || []).length) return []
      return (participant.responsables || [])
        .filter(responsible => responsible.integranteId === personId)
        .map(responsible => ({
          id: `${expense.id}-${participant.etiqueta}-${responsible.integranteId}`,
          fecha: expense.fecha,
          descripcion: `Absorbió a invitado: ${participant.etiqueta}`,
          montoCentavos: responsible.montoCentavos,
        }))
    }
    if (!participant.responsableId || participant.responsableId === participant.integranteId) return []
    if (participant.integranteId === personId) {
      return [{
        id: `${expense.id}-absorbed-${personId}`,
        fecha: expense.fecha,
        descripcion: `Su parte fue absorbida por ${memberName(participant.responsableId)}`,
        montoCentavos: participant.parteCentavos,
      }]
    }
    if (participant.responsableId === personId) {
      return [{
        id: `${expense.id}-absorber-${participant.integranteId}`,
        fecha: expense.fecha,
        descripcion: `Absorbió la parte de ${memberName(participant.integranteId)}`,
        montoCentavos: participant.parteCentavos,
      }]
    }
    return []
  }))

  const timeline = [
    ...relatedExpenses.map(expense => ({
      id: `expense-${expense.id}`,
      fecha: expense.fecha,
      tipo: 'Gasto',
      descripcion: expense.descripcion || expense.concepto || 'Gasto sin descripción',
      montoCentavos: expense.montoTotalCentavos,
    })),
    ...payments
      .filter(payment => payment.deudorId === personId || payment.acreedorId === personId)
      .map(payment => ({
        id: `payment-${payment.id}`,
        fecha: payment.fecha,
        tipo: payment.deudorId === personId ? 'Pago realizado' : 'Pago recibido',
        descripcion: `${memberName(payment.deudorId)} → ${memberName(payment.acreedorId)}${payment.nota ? ` · ${payment.nota}` : ''}`,
        montoCentavos: payment.montoCentavos,
      })),
  ].sort((a, b) => b.fecha.localeCompare(a.fecha))

  if (loading) return <div className="app-state">Cargando detalle…</div>
  if (error) {
    return (
      <div className="card">
        <h1 className="page-title">No se pudo cargar el detalle</h1>
        <p className="page-description">{error}</p>
      </div>
    )
  }
  if (!selectableMembers.length) {
    return <div className="card setup-empty">Agrega integrantes en Ajustes para consultar sus cuentas.</div>
  }

  const selectedMember = memberById.get(personId)
  const oldestOwedDate = debtsOwed
    .map(debt => debt.desdeCuando)
    .filter(Boolean)
    .sort()[0]
  const totalOwed = debtsOwed.reduce((sum, debt) => sum + debt.montoCentavos, 0)
  const totalOwing = debtsOwing.reduce((sum, debt) => sum + debt.montoCentavos, 0)
  const activeMembers = selectableMembers.filter(member => member.activo !== false)
  const previousMembers = selectableMembers.filter(member => member.activo === false)
  return (
    <div className="person-detail-page">
      <div className="person-detail-header">
        <h1 className="page-title">Detalle por persona</h1>
        <p className="page-description">Pagos, cuentas y movimientos de una persona.</p>
      </div>

      <section className="person-pill-selector" aria-label="Elegir persona">
        {activeMembers.map(member => (
          <button
            type="button"
            key={member.id}
            className={`person-selector-card${personId === member.id ? ' selected' : ''}`}
            onClick={() => setPersonId(member.id)}
          >
            <span className="person-avatar">{member.nombre.charAt(0).toLocaleUpperCase()}</span>
            <strong>{member.nombre}</strong>
          </button>
        ))}
        {previousMembers.length > 0 && (
          <>
            {previousMembers.map(member => (
              <button
                type="button"
                key={member.id}
                className={`person-selector-card previous${personId === member.id ? ' selected' : ''}`}
                onClick={() => setPersonId(member.id)}
              >
                <span className="person-avatar">{member.nombre.charAt(0).toLocaleUpperCase()}</span>
                <span><strong>{member.nombre}</strong><small>Anterior</small></span>
              </button>
            ))}
          </>
        )}
      </section>

      {selectedMember && (
        <>
          <div className="stats-grid person-stats">
            <div className="card stat-card person-stat paid">
              <span className="person-stat-icon">✓</span>
              <div>
                <div className="stat-label">Total que pagó</div>
                <div className="stat-value">{format(totalPaid / 100)}</div>
              </div>
            </div>
            <div className="card stat-card person-stat favor">
              <span className="person-stat-icon">←</span>
              <div>
                <div className="stat-label">Le deben</div>
                <div className="stat-value">{format(totalOwing / 100)}</div>
              </div>
            </div>
            <div className="card stat-card person-stat owes">
              <span className="person-stat-icon">→</span>
              <div>
                <div className="stat-label">Debe</div>
                <div className="stat-value">{format(totalOwed / 100)}</div>
                {oldestOwedDate && <small>Desde {formatDate(oldestOwedDate)}</small>}
              </div>
            </div>
          </div>

          {absorbedMovements.length > 0 && (
            <section className="card person-coverage-card">
              <h2>Cómo se comparte su gasto</h2>
              <div className="coverage-list">
                {absorbedMovements.slice(0, 6).map(movement => (
                  <div className="coverage-row" key={movement.id}>
                    <span>{movement.descripcion}</span>
                    <strong>{format(movement.montoCentavos / 100)}</strong>
                  </div>
                ))}
              </div>
            </section>
          )}

          <section className="card">
            <h2>Deudas en contra</h2>
            {debtsOwed.length ? (
              <div className="person-debt-list">
                {debtsOwed.map(debt => (
                  <div className="person-debt-row" key={`${debt.deudorId}-${debt.acreedorId}`}>
                    <span>Debe a <strong>{memberName(debt.acreedorId)}</strong> · Desde {formatDate(debt.desdeCuando) || 'fecha no disponible'}</span>
                    <strong>{format(debt.montoCentavos / 100)}</strong>
                  </div>
                ))}
              </div>
            ) : <p className="setup-muted">No tiene deudas pendientes.</p>}
          </section>

          <section className="card">
            <h2>Deudas a favor</h2>
            {debtsOwing.length ? (
              <div className="person-debt-list">
                {debtsOwing.map(debt => (
                  <div className="person-debt-row" key={`${debt.deudorId}-${debt.acreedorId}`}>
                    <span><strong>{memberName(debt.deudorId)}</strong> le debe · Desde {formatDate(debt.desdeCuando) || 'fecha no disponible'}</span>
                    <strong>{format(debt.montoCentavos / 100)}</strong>
                  </div>
                ))}
              </div>
            ) : <p className="setup-muted">No tiene saldos pendientes a favor.</p>}
          </section>

          <section className="card">
            <h2>Movimientos absorbidos</h2>
            {absorbedMovements.length ? (
              <div className="table-container">
                <table>
                  <thead><tr><th>Fecha</th><th>Movimiento</th><th>Monto</th></tr></thead>
                  <tbody>{absorbedMovements.map(movement => (
                    <tr key={movement.id}>
                      <td>{formatDate(movement.fecha)}</td><td>{movement.descripcion}</td><td>{format(movement.montoCentavos / 100)}</td>
                    </tr>
                  ))}</tbody>
                </table>
              </div>
            ) : <p className="setup-muted">No hay partes absorbidas registradas.</p>}
          </section>

          <section className="card">
            <h2>Cronología de movimientos</h2>
            {timeline.length ? (
              <div className="person-timeline">
                {timeline.map(item => (
                  <article className="timeline-row" key={item.id}>
                    <div className="timeline-date">{formatDate(item.fecha)}</div>
                    <span className={`timeline-kind ${item.tipo.toLocaleLowerCase().includes('pago') ? 'payment' : item.tipo.toLocaleLowerCase().includes('préstamo') ? 'loan' : 'expense'}`}>
                      {item.tipo}
                    </span>
                    <div className="timeline-description">{item.descripcion}</div>
                    <strong>{format(item.montoCentavos / 100)}</strong>
                  </article>
                ))}
              </div>
            ) : <p className="setup-muted">No hay movimientos vinculados a este integrante.</p>}
          </section>
        </>
      )}
    </div>
  )
}
