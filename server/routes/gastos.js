const express = require('express')
const router = express.Router()
const db = require('../db')

function findMember(members, value) {
  return members.find(member => member.id === value || member.nombre === value)
}

function normalizeExpense(body, members) {
  const payerValues = body.pagadores || (body.pagado_por
    ? (Array.isArray(body.pagado_por) ? body.pagado_por : [body.pagado_por]).map(value => ({ integranteId: value }))
    : [])
  const pagadores = payerValues.map(payer => {
    const member = findMember(members, payer.integranteId || payer.memberId)
    if (!member) throw new Error('Un pagador no existe en la configuración.')
    return { integranteId: member.id, montoCentavos: payer.montoCentavos }
  })

  const participants = body.participantes || (body.involucrados || []).map(value => ({ tipo: 'integrante', integranteId: value }))
  const normalizedParticipants = participants.map(participant => {
    if (participant.tipo === 'invitado') return participant
    const member = findMember(members, participant.integranteId || participant.memberId)
    if (!member) throw new Error('Un participante no existe en la configuración.')
    return { ...participant, tipo: 'integrante', integranteId: member.id }
  })

  return {
    ...body,
    fecha: body.fecha,
    descripcion: body.descripcion || body.concepto || '',
    montoTotalCentavos: body.montoTotalCentavos,
    monto: body.monto,
    pagadores,
    participantes: normalizedParticipants,
  }
}

function legacyExpenseView(expense, members) {
  const nameOf = id => (members.find(member => member.id === id) || {}).nombre || id
  return {
    ...expense,
    concepto: expense.descripcion,
    monto: expense.montoTotalCentavos / 100,
    pagado_por: expense.pagadores.map(payer => nameOf(payer.integranteId)),
    involucrados: expense.participantesSnapshot.map(participant =>
      participant.tipo === 'invitado' ? participant.etiqueta : nameOf(participant.integranteId)
    ),
  }
}

router.get('/integrantes', async (_req, res) => {
  try {
    res.json((await db.getMembers()).filter(member => member.activo !== false).map(member => member.nombre))
  } catch (error) {
    console.error('[API] Error al obtener integrantes:', error)
    res.status(500).json({ error: 'Error al obtener integrantes' })
  }
})

router.post('/integrantes', async (req, res) => {
  try {
    const added = await db.addMember(req.body.nombre)
    res.json({ success: true, added })
  } catch (error) {
    console.error('[API] Error al añadir integrante:', error)
    res.status(400).json({ error: error.message })
  }
})

router.get('/', async (_req, res) => {
  try {
    const [expenses, members] = await Promise.all([db.getExpenses(), db.getMembers()])
    res.json(expenses.map(expense => legacyExpenseView(expense, members)))
  } catch (error) {
    console.error('[API] Error al obtener gastos:', error)
    res.status(500).json({ error: 'Error al obtener los gastos' })
  }
})

router.get('/saldos', async (_req, res) => {
  try {
    const [result, members, snapshot] = await Promise.all([db.getBalances(), db.getMembers(), db.getSnapshot()])
    const nameOf = id => (members.find(member => member.id === id) || {}).nombre || id
    const totalGastosCentavos = snapshot.gastos.reduce((sum, expense) => sum + expense.montoTotalCentavos, 0)
    const liquidaciones = result.deudas.map(debt => ({
      de: nameOf(debt.deudorId),
      para: nameOf(debt.acreedorId),
      monto: debt.montoCentavos / 100,
      desdeCuando: debt.desdeCuando,
      movimientos: debt.movimientosPendientes,
    }))
    const saldos = {}
    for (const [id, amount] of Object.entries(result.saldos)) saldos[nameOf(id)] = amount / 100
    res.json({
      totalGastosCentavos,
      totalGastos: totalGastosCentavos / 100,
      deudas: result.deudas,
      obligaciones: result.obligaciones,
      pagos: result.pagos,
      saldosCentavos: result.saldos,
      saldos,
      liquidaciones,
    })
  } catch (error) {
    console.error('[API] Error al calcular saldos:', error)
    res.status(500).json({ error: 'Error al calcular saldos' })
  }
})

router.post('/preview', async (req, res) => {
  try {
    const members = await db.getMembers()
    const input = normalizeExpense(req.body, members)
    res.json(await db.previewExpense(input))
  } catch (error) {
    res.status(400).json({ error: error.message })
  }
})

router.post('/', async (req, res) => {
  try {
    const members = await db.getMembers()
    const input = normalizeExpense(req.body, members)
    if (!input.fecha) return res.status(400).json({ error: 'La fecha es obligatoria.' })
    const gasto = await db.createExpense(input)
    res.status(201).json({ success: true, id: gasto.id, gasto })
  } catch (error) {
    console.error('[API] Error al crear el gasto:', error)
    res.status(400).json({ error: error.message })
  }
})

router.put('/:id', async (req, res) => {
  try {
    const members = await db.getMembers()
    const input = normalizeExpense(req.body, members)
    const updated = await db.updateExpense(req.params.id, input)
    if (!updated) return res.status(404).json({ error: 'Gasto no encontrado' })
    res.json({ success: true })
  } catch (error) {
    console.error('[API] Error al modificar el gasto:', error)
    res.status(400).json({ error: error.message })
  }
})

router.delete('/reset/all', async (_req, res) => {
  try {
    await db.resetLedger()
    res.json({ success: true })
  } catch (error) {
    console.error('[API] Error al reiniciar gastos:', error)
    res.status(500).json({ error: 'Error al reiniciar los gastos' })
  }
})

router.delete('/:id', async (req, res) => {
  try {
    const deleted = await db.deleteExpense(req.params.id)
    if (!deleted) return res.status(404).json({ error: 'Gasto no encontrado' })
    res.json({ success: true })
  } catch (error) {
    console.error('[API] Error al eliminar el gasto:', error)
    res.status(409).json({ error: error.message })
  }
})

module.exports = router
