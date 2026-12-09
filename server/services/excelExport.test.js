const test = require('node:test')
const assert = require('node:assert/strict')
const XLSX = require('xlsx')
const { buildWorkbook } = require('./excelExport')

test('la exportación refleja el saldo neto, FIFO, pagos y moneda configurada', () => {
  const snapshot = {
    gastos: [{
      id: 'expense-1',
      fecha: '2026-04-01',
      descripcion: 'Compra compartida',
      montoTotalCentavos: 1000,
      categoriaId: 'food',
      tipoBase: 'COMPRAS',
      pagadores: [{ integranteId: 'a', montoCentavos: 1000 }],
      participantesSnapshot: [{
        tipo: 'integrante',
        integranteId: 'b',
        nombre: 'Integrante B',
        responsableId: 'b',
        parteCentavos: 1000,
      }],
    }],
    obligaciones: [{
      id: 'obligation-1',
      gastoId: 'expense-1',
      fecha: '2026-04-01',
      deudorId: 'b',
      acreedorId: 'a',
      montoCentavos: 1000,
      origenDetalle: 'Parte compartida del gasto',
    }],
    pagos: [{
      id: 'payment-1',
      fecha: '2026-04-02',
      deudorId: 'b',
      acreedorId: 'a',
      montoCentavos: 400,
      nota: 'Pago parcial',
    }],
  }
  const configuration = {
    configuracion: { moneda: 'USD' },
    integrantes: [
      { id: 'a', nombre: 'Integrante A' },
      { id: 'b', nombre: 'Integrante B' },
    ],
    categorias: [{ id: 'food', nombre: 'Comida', tipoBase: 'COMPRAS' }],
  }

  const workbook = XLSX.read(buildWorkbook(snapshot, configuration), { type: 'buffer', cellNF: true })
  assert.deepEqual(workbook.SheetNames, ['Gastos', 'Deudas netas', 'Saldos integrantes', 'Movimientos', 'Pagos'])

  const debtRows = XLSX.utils.sheet_to_json(workbook.Sheets['Deudas netas'])
  assert.equal(debtRows[0].Deudor, 'Integrante B')
  assert.equal(debtRows[0].Acreedor, 'Integrante A')
  assert.equal(debtRows[0]['Monto pendiente (USD)'], 6)
  assert.equal(debtRows[0]['Desde cuándo'], '2026-04-01')
  assert.match(workbook.Sheets['Deudas netas'].C2.z, /USD/)

  const memberBalanceRows = XLSX.utils.sheet_to_json(workbook.Sheets['Saldos integrantes'])
  assert.equal(memberBalanceRows[0]['Saldo neto (USD)'], 6)
  assert.equal(memberBalanceRows[1]['Saldo neto (USD)'], -6)

  const movementRows = XLSX.utils.sheet_to_json(workbook.Sheets.Movimientos)
  assert.equal(movementRows[0]['Monto original (USD)'], 10)
  assert.equal(movementRows[0]['Monto pendiente (USD)'], 6)
  assert.equal(movementRows[0].Estado, 'Pendiente')

  const paymentRows = XLSX.utils.sheet_to_json(workbook.Sheets.Pagos)
  assert.equal(paymentRows[0]['Monto (USD)'], 4)
  assert.equal(workbook.Sheets.Pagos.D2.z.includes('USD'), true)
})

test('la exportación vacía crea las hojas sin exigir nombres o movimientos', () => {
  const buffer = buildWorkbook({
    gastos: [],
    obligaciones: [],
    pagos: [],
  }, {
    configuracion: { moneda: 'EUR' },
    integrantes: [],
    categorias: [],
  })
  const workbook = XLSX.read(buffer, { type: 'buffer' })
  assert.deepEqual(workbook.SheetNames, ['Gastos', 'Deudas netas', 'Saldos integrantes', 'Movimientos', 'Pagos'])
})
