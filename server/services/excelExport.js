const XLSX = require('xlsx')
const ledger = require('./ledger')

function buildWorkbook(snapshot, configuration) {
  const currency = configuration.configuracion.moneda
  const expenseAmountHeader = `Monto total (${currency})`
  const debtAmountHeader = `Monto pendiente (${currency})`
  const originalAmountHeader = `Monto original (${currency})`
  const paymentAmountHeader = `Monto (${currency})`
  const memberById = new Map(configuration.integrantes.map(member => [member.id, member]))
  const categoryById = new Map(configuration.categorias.map(category => [category.id, category]))
  const nameOf = id => memberById.get(id)?.nombre || id
  const setMoneyFormat = (sheet, columnIndexes, rowCount) => {
    for (let row = 1; row <= rowCount; row++) {
      for (const column of columnIndexes) {
        const cell = sheet[XLSX.utils.encode_cell({ r: row, c: column })]
        if (cell && cell.t === 'n') cell.z = `#,##0.00 "${currency}"`
      }
    }
  }
  const workbook = XLSX.utils.book_new()
  const expenseRows = snapshot.gastos
    .slice()
    .sort((left, right) => left.fecha.localeCompare(right.fecha))
    .map(expense => {
      const category = categoryById.get(expense.categoriaId)
      const payerSummary = (expense.pagadores || []).map(payer =>
        `${nameOf(payer.integranteId)} (${(payer.montoCentavos / 100).toFixed(2)} ${currency})`
      ).join(', ')
      const participantSummary = (expense.participantesSnapshot || []).map(participant => {
        if (participant.tipo === 'invitado') {
          const responsible = (participant.responsables || [])
            .map(item => nameOf(item.integranteId))
            .join(', ')
          return responsible
            ? `${participant.etiqueta} (absorbido por ${responsible})`
            : participant.etiqueta
        }
        return participant.responsableId && participant.responsableId !== participant.integranteId
          ? `${nameOf(participant.integranteId)} (absorbido por ${nameOf(participant.responsableId)})`
          : nameOf(participant.integranteId)
      }).join(', ')
      return {
        Fecha: expense.fecha,
        Descripción: expense.descripcion || '',
        Categoría: category?.nombre || 'Sin categoría',
        Área: expense.tipoBase,
        [expenseAmountHeader]: expense.montoTotalCentavos / 100,
        Pagadores: payerSummary,
        Participantes: participantSummary || (expense.beneficiarioId ? nameOf(expense.beneficiarioId) : ''),
      }
    })
  const expensesSheet = XLSX.utils.json_to_sheet(expenseRows, {
    header: ['Fecha', 'Descripción', 'Categoría', 'Área', expenseAmountHeader, 'Pagadores', 'Participantes'],
  })
  expensesSheet['!cols'] = [
    { wch: 13 }, { wch: 36 }, { wch: 30 }, { wch: 22 },
    { wch: 20 }, { wch: 42 }, { wch: 48 },
  ]
  setMoneyFormat(expensesSheet, [4], expenseRows.length)
  XLSX.utils.book_append_sheet(workbook, expensesSheet, 'Gastos')

  const balances = ledger.calculateBalances(snapshot.obligaciones, snapshot.pagos)
  const debtRows = balances.deudas.map(debt => ({
    Deudor: nameOf(debt.deudorId),
    Acreedor: nameOf(debt.acreedorId),
    [debtAmountHeader]: debt.montoCentavos / 100,
    'Desde cuándo': debt.desdeCuando || '',
  }))
  const balanceSheet = XLSX.utils.json_to_sheet(debtRows.length ? debtRows : [{
    Deudor: '',
    Acreedor: '',
    [debtAmountHeader]: '',
    'Desde cuándo': '',
  }], { header: ['Deudor', 'Acreedor', debtAmountHeader, 'Desde cuándo'] })
  balanceSheet['!cols'] = [{ wch: 28 }, { wch: 28 }, { wch: 22 }, { wch: 18 }]
  setMoneyFormat(balanceSheet, [2], debtRows.length)
  XLSX.utils.book_append_sheet(workbook, balanceSheet, 'Deudas netas')

  const memberBalanceHeader = `Saldo neto (${currency})`
  const memberBalanceRows = configuration.integrantes.map(member => ({
    Integrante: member.nombre,
    Estado: member.activo === false ? 'Inactivo' : 'Activo',
    [memberBalanceHeader]: (balances.saldos[member.id] || 0) / 100,
  }))
  const memberBalancesSheet = XLSX.utils.json_to_sheet(memberBalanceRows, {
    header: ['Integrante', 'Estado', memberBalanceHeader],
  })
  memberBalancesSheet['!cols'] = [{ wch: 30 }, { wch: 14 }, { wch: 22 }]
  setMoneyFormat(memberBalancesSheet, [2], memberBalanceRows.length)
  XLSX.utils.book_append_sheet(workbook, memberBalancesSheet, 'Saldos integrantes')

  const pendingByObligation = new Map()
  for (const debt of balances.deudas) {
    for (const movement of debt.movimientosPendientes) {
      pendingByObligation.set(movement.id, { debt, movement })
    }
  }
  const movementsRows = []
  for (const obligation of snapshot.obligaciones) {
    const pending = pendingByObligation.get(obligation.id)
    movementsRows.push({
      Fecha: obligation.fecha,
      Deudor: nameOf(obligation.deudorId),
      Acreedor: nameOf(obligation.acreedorId),
      Descripción: obligation.origenDetalle || '',
      [originalAmountHeader]: obligation.montoCentavos / 100,
      [debtAmountHeader]: (pending ? pending.movement.pendienteCentavos : 0) / 100,
      Estado: pending ? 'Pendiente' : 'Saldado',
    })
  }
  const movementsSheet = XLSX.utils.json_to_sheet(movementsRows, {
    header: ['Fecha', 'Deudor', 'Acreedor', 'Descripción', originalAmountHeader, debtAmountHeader, 'Estado'],
  })
  movementsSheet['!cols'] = [
    { wch: 13 }, { wch: 28 }, { wch: 28 }, { wch: 32 },
    { wch: 22 }, { wch: 22 }, { wch: 14 },
  ]
  setMoneyFormat(movementsSheet, [4, 5], movementsRows.length)
  XLSX.utils.book_append_sheet(workbook, movementsSheet, 'Movimientos')

  const paymentRows = snapshot.pagos.map(payment => ({
    Fecha: payment.fecha,
    Deudor: nameOf(payment.deudorId),
    Acreedor: nameOf(payment.acreedorId),
    [paymentAmountHeader]: payment.montoCentavos / 100,
    Nota: payment.nota || '',
  }))
  const paymentsSheet = XLSX.utils.json_to_sheet(paymentRows, {
    header: ['Fecha', 'Deudor', 'Acreedor', paymentAmountHeader, 'Nota'],
  })
  paymentsSheet['!cols'] = [{ wch: 13 }, { wch: 28 }, { wch: 28 }, { wch: 22 }, { wch: 42 }]
  setMoneyFormat(paymentsSheet, [3], paymentRows.length)
  XLSX.utils.book_append_sheet(workbook, paymentsSheet, 'Pagos')

  return XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' })
}

module.exports = { buildWorkbook }
