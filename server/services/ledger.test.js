const test = require('node:test')
const assert = require('node:assert/strict')
const ledger = require('./ledger')

const integrantes = ['A', 'B', 'C', 'D'].map(id => ({ id, nombre: id, activo: true }))
const categoria = { id: 'food', nombre: 'Comida', tipoBase: 'COMPRAS', activa: true }
const context = {
  integrantes,
  categorias: [categoria],
  reglasAbsorcion: [],
  reglasInvitado: [],
  configuracion: {},
}
const expense = (overrides = {}) => ({
  id: 'g1',
  fecha: '2026-01-01',
  montoTotalCentavos: 100,
  categoriaId: 'food',
  tipoBase: 'COMPRAS',
  pagadores: [{ integranteId: 'A' }],
  participantes: [{ tipo: 'integrante', integranteId: 'B' }, { tipo: 'integrante', integranteId: 'C' }],
  ...overrides,
})

test('divide centavos sin pérdida y reparte el resto de forma estable', () => {
  assert.deepEqual(ledger.splitCents(101, 3), [34, 34, 33])
  const result = ledger.buildExpense(expense({ montoTotalCentavos: 101 }), context)
  assert.equal(result.obligaciones.reduce((sum, item) => sum + item.montoCentavos, 0), 101)
})

test('acepta aportes explícitos combinados con pagadores de aporte igualitario', () => {
  const result = ledger.buildExpense(expense({
    montoTotalCentavos: 101,
    pagadores: [{ integranteId: 'A', montoCentavos: 20 }, { integranteId: 'D' }],
    participantes: [{ tipo: 'integrante', integranteId: 'B' }],
  }), context)
  assert.deepEqual(result.gasto.pagadores.map(item => item.montoCentavos), [20, 81])
  assert.equal(result.obligaciones.reduce((sum, item) => sum + item.montoCentavos, 0), 101)
})

test('aplica absorciones encadenadas y rechaza ciclos', () => {
  const chained = { ...context, reglasAbsorcion: [{ absorbidoId: 'A', absorbeId: 'B' }, { absorbidoId: 'B', absorbeId: 'C' }] }
  const result = ledger.buildExpense(expense({ pagadores: [{ integranteId: 'D' }], participantes: [{ tipo: 'integrante', integranteId: 'A' }] }), chained)
  assert.equal(result.obligaciones[0].deudorId, 'C')
  assert.throws(() => ledger.validateAbsorptions(integrantes, [
    { absorbidoId: 'A', absorbeId: 'B' },
    { absorbidoId: 'B', absorbeId: 'A' },
  ]), /ciclos/)
})

test('guarda como snapshot la excepción puntual de absorción de un invitado', () => {
  const result = ledger.buildExpense(expense({
    participantes: [
      { tipo: 'integrante', integranteId: 'B' },
      { tipo: 'invitado', etiqueta: 'Amiga', absorbePorIds: ['C'] },
    ],
  }), { ...context, reglasAbsorcion: [{ absorbidoId: 'C', absorbeId: 'D' }] })
  const guest = result.gasto.participantesSnapshot.find(item => item.tipo === 'invitado')
  assert.deepEqual(guest.absorbePorIds, ['C'])
  assert.equal(guest.responsables[0].integranteId, 'D')
  assert.equal(guest.responsables[0].montoCentavos, 50)
})

test('préstamo informal crea deuda directa y no aplica absorción salvo indicación expresa', () => {
  const rules = { ...context, reglasAbsorcion: [{ absorbidoId: 'B', absorbeId: 'C' }] }
  const loan = expense({
    tipoBase: 'PRESTAMO_INFORMAL',
    categoriaId: 'loan',
    beneficiarioId: 'B',
    pagadores: [{ integranteId: 'A' }],
    participantes: [],
  })
  const direct = ledger.buildExpense(loan, rules)
  assert.equal(direct.obligaciones[0].deudorId, 'B')
  const absorbed = ledger.buildExpense({ ...loan, id: 'g2', aplicarAbsorcion: true }, rules)
  assert.equal(absorbed.obligaciones[0].deudorId, 'C')
})

test('FIFO conserva el movimiento impago más antiguo tras pagos parciales', () => {
  const obligaciones = [
    { id: 'old', gastoId: 'g1', fecha: '2026-01-01', deudorId: 'B', acreedorId: 'A', montoCentavos: 100 },
    { id: 'new', gastoId: 'g2', fecha: '2026-02-01', deudorId: 'B', acreedorId: 'A', montoCentavos: 100 },
  ]
  const first = ledger.calculateBalances(obligaciones, [
    { deudorId: 'B', acreedorId: 'A', montoCentavos: 50, fecha: '2026-02-05' },
  ])
  assert.equal(first.deudas[0].montoCentavos, 150)
  assert.equal(first.deudas[0].desdeCuando, '2026-01-01')
  assert.deepEqual(first.deudas[0].movimientosPendientes.map(item => item.pendienteCentavos), [50, 100])

  const second = ledger.calculateBalances(obligaciones, [
    { deudorId: 'B', acreedorId: 'A', montoCentavos: 100, fecha: '2026-02-05' },
  ])
  assert.equal(second.deudas[0].montoCentavos, 100)
  assert.equal(second.deudas[0].desdeCuando, '2026-02-01')
})
