import { useEffect, useMemo, useState } from 'react'
import { createPago, deletePago, getConfiguracion, getGastos, getPagos, getSaldos, resetAllGastos } from '../api'
import ConfirmDialog from '../components/ConfirmDialog'
import { formatDate } from '../utils/formatDate'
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
  const [paymentToDelete, setPaymentToDelete] = useState(null)
  const [deletingPayment, setDeletingPayment] = useState(false)
  const [resetting, setResetting] = useState(false)
  const [paymentMode, setPaymentMode] = useState('full')
  const [openDebtDetails, setOpenDebtDetails] = useState(null)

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
    setPaymentMode('full')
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

  const removePayment = payment => setPaymentToDelete(payment)

  const confirmRemovePayment = async () => {
    if (!paymentToDelete) return
    setDeletingPayment(true)
    try {
      await deletePago(paymentToDelete.id)
      setPaymentToDelete(null)
      await loadData(true)
    } catch (deleteError) {
      setError(deleteError.message)
    } finally {
      setDeletingPayment(false)
    }
  }

  const resetLedger = async () => {
    setResetting(true)
    try {
      await resetAllGastos()
      setShowResetConfirmation(false)
      await loadData(true)
    } catch (resetError) {
      setError(resetError.message)
    } finally {
      setResetting(false)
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
    <div className="dashboard-page">
      <div className="dashboard-page-header">
        <div>
          <h1 className="page-title">Resumen y deudas</h1>
          <p className="page-description">Un vistazo rápido a quién debe y cuánto falta pagar.</p>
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
        <div className="card stat-card dashboard-summary-card">
          <div className="summary-icon">◆</div>
          <div>
            <div className="stat-label">Gastado entre todos</div>
            <div className="stat-value">{format((data.totalGastosCentavos || 0) / 100)}</div>
          </div>
        </div>
        <div className="card stat-card dashboard-summary-card">
          <div className="summary-icon pending">↔</div>
          <div>
            <div className="stat-label">Cuentas por resolver</div>
            <div className="stat-value">{debtCount}</div>
          </div>
        </div>
      </div>

      <section className="card debts-card">
        <div className="section-title-row">
          <div>
            <h2>Quién le debe a quién</h2>
            <p className="page-description">Las cuentas pendientes, ordenadas para resolver más rápido.</p>
          </div>
        </div>
        {debts.length === 0 ? (
          <div className="debt-empty">
            <span>✓</span>
            <div>
              <h3>Están todos al día</h3>
              <p>No hay deudas pendientes.</p>
            </div>
          </div>
        ) : (
          <div className="debt-list">
            {debts.map(debt => (
              <article className="debt-row" key={`${debt.deudorId}-${debt.acreedorId}`}>
                <div className="debt-parties-new">
                  <div className="person-chip">
                    <span className="mini-avatar">{memberName(debt.deudorId).charAt(0).toLocaleUpperCase()}</span>
                    <div><small>Debe</small><strong>{memberName(debt.deudorId)}</strong></div>
                  </div>
                  <span className="debt-arrow" aria-hidden="true">→</span>
                  <div className="person-chip">
                    <span className="mini-avatar creditor">{memberName(debt.acreedorId).charAt(0).toLocaleUpperCase()}</span>
                    <div><small>A</small><strong>{memberName(debt.acreedorId)}</strong></div>
                  </div>
                </div>
                <div className="debt-main-amount">
                  <strong>{format(debt.montoCentavos / 100)}</strong>
                  <span>Desde {formatDate(debt.desdeCuando) || 'fecha no disponible'}</span>
                </div>
                <div className="debt-actions">
                  <button className="btn btn-secondary" type="button" onClick={() => setOpenDebtDetails(
                    openDebtDetails === `${debt.deudorId}-${debt.acreedorId}` ? null : `${debt.deudorId}-${debt.acreedorId}`
                  )}>Ver detalle</button>
                  <button className="btn" type="button" onClick={() => openPayment(debt)}>Registrar pago</button>
                </div>
                {openDebtDetails === `${debt.deudorId}-${debt.acreedorId}` && (
                  <div className="debt-detail-panel">
                    {(debt.movimientosPendientes || []).length === 0 ? (
                      <p className="setup-muted">No hay movimientos pendientes separados.</p>
                    ) : (debt.movimientosPendientes || []).map(movement => {
                      const expense = expenses.find(item => item.id === movement.gastoId)
                      return (
                        <div className="debt-movement" key={movement.id}>
                          <div>
                            <strong>{expense?.descripcion || movement.origenDetalle || 'Movimiento pendiente'}</strong>
                            <span>{formatDate(movement.fecha)}</span>
                          </div>
                          <b>{format(movement.pendienteCentavos / 100)}</b>
                        </div>
                      )
                    })}
                  </div>
                )}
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
                <div className="member-balance-name">
                  <span className="mini-avatar">{member.nombre.charAt(0).toLocaleUpperCase()}</span>
                  <span>{member.nombre}{member.activo === false ? ' · Anterior' : ''}</span>
                </div>
                {balance === 0 ? (
                  <strong className="neutral-text">Al día</strong>
                ) : (
                  <strong className={balance < 0 ? 'negative-text' : 'positive-text'}>
                    {balance < 0 ? 'Debe ' : 'Le deben '}
                    {format(Math.abs(balance) / 100)}
                  </strong>
                )}
              </div>
            )
          })}
        </div>
      </section>

      <section className="card payment-history-card">
        <h2>Últimos pagos registrados</h2>
        {payments.length === 0 ? (
          <div className="payment-empty">Cuando registres un pago, aparecerá aquí.</div>
        ) : (
          <div className="table-container">
            <table>
              <thead>
                <tr><th>Fecha</th><th>Deudor</th><th>Acreedor</th><th>Monto</th><th>Nota</th><th>Acción</th></tr>
              </thead>
              <tbody>
                {[...payments].sort((a, b) => b.fecha.localeCompare(a.fecha)).map(payment => (
                  <tr key={payment.id}>
                    <td>{formatDate(payment.fecha)}</td>
                    <td>{memberName(payment.deudorId)}</td>
                    <td>{memberName(payment.acreedorId)}</td>
                    <td>{format(payment.montoCentavos / 100)}</td>
                    <td>{payment.nota || '—'}</td>
                    <td><button className="btn-icon danger-text" onClick={() => removePayment(payment)}>Anular</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {selectedDebt && (
        <div className="modal-overlay">
          <div className="modal-content payment-modal">
            <div className="modal-header">
              <h2 className="modal-title">Registrar pago</h2>
              <button className="btn-icon modal-close" type="button" onClick={() => setSelectedDebt(null)} aria-label="Cerrar">✕</button>
            </div>
            <form className="payment-modal-form" onSubmit={submitPayment}>
              <div className="payment-modal-body">
              <div className="payment-direction">
                <div><span>Deudor</span><strong>{memberName(selectedDebt.deudorId)}</strong></div>
                <span>→</span>
                <div><span>Acreedor</span><strong>{memberName(selectedDebt.acreedorId)}</strong></div>
              </div>
              <div className="payment-mode-options">
                <button
                  type="button"
                  className={paymentMode === 'full' ? 'active' : ''}
                  onClick={() => {
                    setPaymentMode('full')
                    setPaymentForm(current => ({ ...current, monto: (selectedDebt.montoCentavos / 100).toFixed(2) }))
                  }}
                >
                  Saldar todo
                  <strong>{format(selectedDebt.montoCentavos / 100)}</strong>
                </button>
                <button
                  type="button"
                  className={paymentMode === 'partial' ? 'active' : ''}
                  onClick={() => setPaymentMode('partial')}
                >
                  Pago parcial
                  <strong>Elegir monto</strong>
                </button>
              </div>
              <div className="form-group">
                <label htmlFor="payment-amount">Monto del pago</label>
                <input
                  id="payment-amount"
                  className="input payment-amount-input"
                  type="number"
                  min="0.01"
                  max={(selectedDebt.montoCentavos / 100).toFixed(2)}
                  step="0.01"
                  required
                  value={paymentForm.monto}
                  onChange={event => {
                    setPaymentMode('partial')
                    setPaymentForm(current => ({ ...current, monto: event.target.value }))
                  }}
                />
                <p className="payment-live-result">
                  Quedará debiendo {format(Math.max(0, selectedDebt.montoCentavos - cents(paymentForm.monto)) / 100)}
                </p>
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
              </div>
              <div className="payment-modal-footer">
              <div className="modal-actions">
                <button className="btn btn-secondary" type="button" onClick={() => setSelectedDebt(null)} disabled={savingPayment}>Cancelar</button>
                <button className="btn" type="submit" disabled={savingPayment}>{savingPayment ? 'Registrando…' : 'Guardar pago'}</button>
              </div>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(paymentToDelete)}
        title="¿Anular este pago?"
        message={paymentToDelete
          ? `Se volverá a calcular lo que queda pendiente entre ${memberName(paymentToDelete.deudorId)} y ${memberName(paymentToDelete.acreedorId)}.`
          : ''}
        confirmLabel="Anular pago"
        danger
        busy={deletingPayment}
        onConfirm={confirmRemovePayment}
        onCancel={() => setPaymentToDelete(null)}
      />
      <ConfirmDialog
        open={showResetConfirmation}
        title="¿Borrar todo el historial?"
        message="Se quitarán los gastos y pagos guardados. Esta decisión no se puede deshacer."
        confirmLabel="Borrar historial"
        danger
        busy={resetting}
        onConfirm={resetLedger}
        onCancel={() => setShowResetConfirmation(false)}
      />
    </div>
  )
}
