import { useEffect, useMemo, useState } from 'react'
import { createPago, deletePago, getConfiguracion, getGastos, getPagos, getSaldos, resetAllGastos } from '../api'
import { formatMoney } from '../utils/formatMoney'

function localDate() {
  const now = new Date()
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
}

function cents(value) {
  const amount = Number(value)
  return Number.isFinite(amount) ? Math.round(amount * 100) : 0
}

export default function DashboardGastos() {
  const [data, setData] = useState(null)
  const [configuration, setConfiguration] = useState(null)
  const [payments, setPayments] = useState([])
  const [expenses, setExpenses] = useState([])
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState('')
  const [selectedDebt, setSelectedDebt] = useState(null)
  const [paymentForm, setPaymentForm] = useState({ monto: '', fecha: localDate(), nota: '' })
  const [savingPayment, setSavingPayment] = useState(false)
  const [showResetConfirmation, setShowResetConfirmation] = useState(false)

  const members = configuration?.integrantes || []
  const memberById = useMemo(() => new Map(members.map(member => [member.id, member])), [members])
  const currency = configuration?.configuracion?.moneda
  const memberName = id => memberById.get(id)?.nombre || id
  const format = amount => formatMoney(amount, currency)

  const loadData = async (refresh = false) => {
    try {
      refresh ? setRefreshing(true) : setLoading(true)
      setError('')
      const [summary, config, paymentHistory, expenseHistory] = await Promise.all([
        getSaldos(),
        getConfiguracion(),
        getPagos(),
        getGastos(),
      ])
      setData(summary)
      setConfiguration(config)
      setPayments(paymentHistory)
      setExpenses(expenseHistory)
    } catch (loadError) {
      setError(loadError.message)
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }

  useEffect(() => { loadData() }, [])

  const openPayment = debt => {
    setSelectedDebt(debt)
    setPaymentForm({
      monto: (debt.montoCentavos / 100).toFixed(2),
      fecha: localDate(),
      nota: '',
    })
    setError('')
  }

  const submitPayment = async event => {
    event.preventDefault()
    if (!selectedDebt) return
    const amountCentavos = cents(paymentForm.monto)
    if (amountCentavos <= 0 || amountCentavos > selectedDebt.montoCentavos) {
      setError('El pago debe ser mayor que cero y no superar el saldo pendiente.')
      return
    }
    setSavingPayment(true)
    setError('')
    try {
      await createPago({
        deudorId: selectedDebt.deudorId,
        acreedorId: selectedDebt.acreedorId,
        montoCentavos: amountCentavos,
        fecha: paymentForm.fecha,
        nota: paymentForm.nota.trim(),
      })
      setSelectedDebt(null)
      await loadData(true)
    } catch (paymentError) {
      setError(paymentError.message)
    } finally {
      setSavingPayment(false)
    }
  }

  const removePayment = async payment => {
    if (!window.confirm(`¿Eliminar el pago de ${format(payment.montoCentavos / 100)}? Se recalculará el saldo.`)) return
    try {
      await deletePago(payment.id)
      await loadData(true)
    } catch (deleteError) {
      setError(deleteError.message)
    }
  }

  const resetLedger = async () => {
    try {
      await resetAllGastos()
      setShowResetConfirmation(false)
      await loadData(true)
    } catch (resetError) {
      setError(resetError.message)
    }
  }

  if (loading) return <div className="app-state">Calculando saldos…</div>
  if (!data || !configuration) {
    return (
      <div className="card">
        <h1 className="page-title">No se pudieron cargar los saldos</h1>
        <p className="page-description">{error}</p>
        <button className="btn" onClick={() => loadData()}>Reintentar</button>
      </div>
    )
  }

  const debts = data.deudas || []
  const balances = data.saldosCentavos || {}
  const debtCount = debts.length

  return (
    <div>
      <div className="flex-row justify-between mb-4">
        <div>
          <h1 className="page-title">Saldos y deudas</h1>
          <p className="page-description">Obligaciones pendientes consolidadas entre integrantes.</p>
        </div>
        <div className="dashboard-actions">
          <button className="btn btn-secondary" onClick={() => loadData(true)} disabled={refreshing}>
            {refreshing ? 'Actualizando…' : 'Actualizar'}
          </button>
          <button className="btn btn-danger" onClick={() => setShowResetConfirmation(true)}>
            Reiniciar historial
          </button>
        </div>
      </div>

      {error && <div className="setup-error" role="alert">{error}</div>}

      <div className="stats-grid">
        <div className="card stat-card">
          <div className="stat-label">Total registrado</div>
          <div className="stat-value">{format((data.totalGastosCentavos || 0) / 100)}</div>
        </div>
        <div className="card stat-card">
          <div className="stat-label">Deudas pendientes</div>
          <div className="stat-value">{debtCount}</div>
        </div>
      </div>

      <section className="card debts-card">
        <div className="section-title-row">
          <div>
            <h2>Quién le debe a quién</h2>
            <p className="page-description">Los pagos parciales se aplican primero a los movimientos más antiguos.</p>
          </div>
        </div>
        {debts.length === 0 ? (
          <div className="setup-empty">No hay deudas pendientes. Las cuentas están saldadas.</div>
        ) : (
          <div className="debt-list">
            {debts.map(debt => (
              <article className="debt-row" key={`${debt.deudorId}-${debt.acreedorId}`}>
                <div className="debt-parties">
                  <strong>{memberName(debt.deudorId)}</strong>
                  <span>debe a</span>
                  <strong>{memberName(debt.acreedorId)}</strong>
                </div>
                <div className="debt-amount">{format(debt.montoCentavos / 100)}</div>
                <div className="debt-date">Desde {debt.desdeCuando || 'fecha no disponible'}</div>
                <div className="debt-actions">
                  <button className="btn btn-secondary" type="button" onClick={() => openPayment(debt)}>Registrar pago</button>
                  <details className="debt-details">
                    <summary>Ver movimientos</summary>
                    <div className="debt-movements">
                      {(debt.movimientosPendientes || []).map(movement => {
                        const expense = expenses.find(item => item.id === movement.gastoId)
                        return (
                          <div className="debt-movement" key={movement.id}>
                            <span>{movement.fecha} · {expense?.descripcion || movement.origenDetalle || 'Movimiento'}</span>
                            <strong>{format(movement.pendienteCentavos / 100)}</strong>
                          </div>
                        )
                      })}
                    </div>
                  </details>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      <section className="card member-balances-card">
        <h2>Saldos por integrante</h2>
        <div className="member-balance-grid">
          {members.map(member => {
            const balance = balances[member.id] || 0
            return (
              <div className="member-balance" key={member.id}>
                <span>{member.nombre}{member.activo === false ? ' (inactivo)' : ''}</span>
                <strong className={balance < 0 ? 'negative-text' : 'positive-text'}>
                  {balance < 0 ? 'Debe ' : 'A favor '}
                  {format(Math.abs(balance) / 100)}
                </strong>
              </div>
            )
          })}
        </div>
      </section>

      <section className="card payment-history-card">
        <h2>Historial de pagos</h2>
        {payments.length === 0 ? (
          <div className="setup-empty">Todavía no hay pagos registrados.</div>
        ) : (
          <div className="table-container">
            <table>
              <thead>
                <tr><th>Fecha</th><th>Deudor</th><th>Acreedor</th><th>Monto</th><th>Nota</th><th>Acción</th></tr>
              </thead>
              <tbody>
                {[...payments].sort((a, b) => b.fecha.localeCompare(a.fecha)).map(payment => (
                  <tr key={payment.id}>
                    <td>{payment.fecha}</td>
                    <td>{memberName(payment.deudorId)}</td>
                    <td>{memberName(payment.acreedorId)}</td>
                    <td>{format(payment.montoCentavos / 100)}</td>
                    <td>{payment.nota || '—'}</td>
                    <td><button className="btn-icon danger-text" onClick={() => removePayment(payment)}>Eliminar</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {selectedDebt && (
        <div className="modal-overlay">
          <div className="modal-content">
            <div className="modal-header">
              <h2 className="modal-title">Registrar pago</h2>
              <button className="btn-icon" type="button" onClick={() => setSelectedDebt(null)}>Cerrar</button>
            </div>
            <p className="page-description">
              {memberName(selectedDebt.deudorId)} paga a {memberName(selectedDebt.acreedorId)}.
              Saldo pendiente: <strong>{format(selectedDebt.montoCentavos / 100)}</strong>
            </p>
            <form onSubmit={submitPayment}>
              <div className="form-group">
                <label htmlFor="payment-amount">Monto del pago</label>
                <input
                  id="payment-amount"
                  className="input"
                  type="number"
                  min="0.01"
                  max={(selectedDebt.montoCentavos / 100).toFixed(2)}
                  step="0.01"
                  required
                  value={paymentForm.monto}
                  onChange={event => setPaymentForm(current => ({ ...current, monto: event.target.value }))}
                />
              </div>
              <div className="form-group">
                <label htmlFor="payment-date">Fecha</label>
                <input
                  id="payment-date"
                  className="input"
                  type="date"
                  required
                  value={paymentForm.fecha}
                  onChange={event => setPaymentForm(current => ({ ...current, fecha: event.target.value }))}
                />
              </div>
              <div className="form-group">
                <label htmlFor="payment-note">Nota (opcional)</label>
                <input
                  id="payment-note"
                  className="input"
                  value={paymentForm.nota}
                  onChange={event => setPaymentForm(current => ({ ...current, nota: event.target.value }))}
                />
              </div>
              {error && <div className="setup-error" role="alert">{error}</div>}
              <div className="modal-actions">
                <button className="btn btn-secondary" type="button" onClick={() => setSelectedDebt(null)} disabled={savingPayment}>Cancelar</button>
                <button className="btn" type="submit" disabled={savingPayment}>{savingPayment ? 'Registrando…' : 'Guardar pago'}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showResetConfirmation && (
        <div className="modal-overlay">
          <div className="modal-content">
            <h2 className="modal-title">¿Reiniciar todo el historial?</h2>
            <p className="page-description">Se eliminarán gastos, obligaciones y pagos. Esta acción no se puede deshacer.</p>
            <div className="modal-actions">
              <button className="btn btn-secondary" onClick={() => setShowResetConfirmation(false)}>Cancelar</button>
              <button className="btn btn-danger" onClick={resetLedger}>Reiniciar historial</button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
