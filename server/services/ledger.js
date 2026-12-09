const TYPES = new Set(['COMPRAS', 'SERVICIOS', 'PRESTAMO_INFORMAL'])

function assert(condition, message) {
  if (!condition) throw new Error(message)
}

function splitCents(amount, count) {
  assert(Number.isSafeInteger(amount) && amount >= 0, 'El monto debe expresarse en centavos enteros.')
  assert(Number.isInteger(count) && count > 0, 'Se necesita al menos un participante.')
  const base = Math.floor(amount / count)
  const remainder = amount % count
  return Array.from({ length: count }, (_, index) => base + (index < remainder ? 1 : 0))
}

function validateAbsorptions(members, rules) {
  const memberIds = new Set(members.map(member => member.id))
  const absorberByMember = new Map()

  for (const rule of rules || []) {
    const absorbedId = rule.absorbidoId || rule.absorbidoPorId
    const absorberId = rule.absorbeId || rule.responsableId
    assert(memberIds.has(absorbedId) && memberIds.has(absorberId), 'La regla de absorción referencia un integrante inexistente.')
    assert(absorbedId !== absorberId, 'Un integrante no puede absorberse a sí mismo.')
    assert(!absorberByMember.has(absorbedId), 'Cada integrante puede tener un único responsable permanente.')
    absorberByMember.set(absorbedId, absorberId)
  }

  for (const memberId of absorberByMember.keys()) {
    resolveResponsible(memberId, absorberByMember)
  }
  return absorberByMember
}

function resolveResponsible(memberId, absorberByMember) {
  const visited = new Set()
  let current = memberId
  while (absorberByMember.has(current)) {
    assert(!visited.has(current), 'Las reglas de absorción no pueden formar ciclos.')
    visited.add(current)
    current = absorberByMember.get(current)
  }
  assert(!visited.has(current), 'Las reglas de absorción no pueden formar ciclos.')
  return current
}

function toCents(value, centsValue) {
  if (Number.isSafeInteger(centsValue)) {
    assert(centsValue > 0, 'El monto debe ser mayor que cero.')
    return centsValue
  }
  const amount = Number(value)
  assert(Number.isFinite(amount) && amount > 0, 'El monto debe ser mayor que cero.')
  const cents = Math.round(amount * 100)
  assert(Number.isSafeInteger(cents) && cents > 0, 'El monto supera el rango admitido.')
  return cents
}

function assertDate(value, label) {
  const validFormat = typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)
  const parsed = validFormat ? new Date(value + 'T00:00:00.000Z') : null
  assert(parsed && !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value,
    (label || 'La fecha') + ' debe tener formato YYYY-MM-DD y ser válida.')
}

function normalizePayers(expense, totalCents, memberIds) {
  const payers = expense.pagadores || (expense.pagadoPorId ? [{ integranteId: expense.pagadoPorId }] : [])
  assert(payers.length > 0, 'Debe indicarse al menos un pagador.')
  const ids = new Set()
  const contributions = payers.map(payer => payer.montoCentavos)
  const specified = contributions.filter(Number.isSafeInteger)
  const unspecifiedIndexes = contributions
    .map((amount, index) => Number.isSafeInteger(amount) ? -1 : index)
    .filter(index => index >= 0)
  if (unspecifiedIndexes.length === payers.length) {
    contributions.splice(0, contributions.length, ...splitCents(totalCents, payers.length))
  } else if (unspecifiedIndexes.length > 0) {
    const remaining = totalCents - specified.reduce((sum, amount) => sum + amount, 0)
    assert(remaining >= 0, 'Los aportes informados superan el monto total.')
    const remainingShares = splitCents(remaining, unspecifiedIndexes.length)
    unspecifiedIndexes.forEach((index, shareIndex) => { contributions[index] = remainingShares[shareIndex] })
  }

  assert(payers.every((payer, index) => {
    const id = payer.integranteId || payer.memberId
    if (!memberIds.has(id) || ids.has(id)) return false
    ids.add(id)
    return Number.isSafeInteger(contributions[index]) && contributions[index] >= 0
  }), 'Los pagadores deben ser integrantes válidos y no repetirse.')
  assert(contributions.reduce((sum, amount) => sum + amount, 0) === totalCents, 'Los aportes de los pagadores deben sumar el monto total.')
  return payers.map((payer, index) => ({
    integranteId: payer.integranteId || payer.memberId,
    montoCentavos: contributions[index],
  })).filter(payer => payer.montoCentavos > 0)
}

function distributeAcrossMembers(amount, memberIds) {
  const uniqueIds = [...new Set(memberIds)]
  assert(uniqueIds.length > 0, 'No hay integrantes que puedan absorber esta parte.')
  const amounts = splitCents(amount, uniqueIds.length)
  return uniqueIds.map((integranteId, index) => ({ integranteId, montoCentavos: amounts[index] }))
}

function buildExpense(expense, context) {
  assertDate(expense.fecha, 'La fecha del gasto')
  const members = context.integrantes || []
  const memberById = new Map(members.map(member => [member.id, member]))
  const memberIds = new Set((context.allowInactive
    ? members
    : members.filter(member => member.activo !== false)
  ).map(member => member.id))
  const categories = context.categorias || []
  const category = categories.find(item => item.id === expense.categoriaId)
  const tipoBase = expense.tipoBase || (category && category.tipoBase)
  assert(TYPES.has(tipoBase), 'El tipo de categoría no es válido.')
  if (category) assert(category.tipoBase === tipoBase, 'El tipo base no coincide con la categoría.')

  const totalCents = toCents(expense.monto, expense.montoTotalCentavos)
  const pagadores = normalizePayers(expense, totalCents, memberIds)
  const rules = validateAbsorptions(members, context.reglasAbsorcion || [])
  const guestRules = context.reglasInvitado || []
  const obligations = []
  const participantsSnapshot = []
  const assertActiveResponsible = id => {
    const responsibleId = resolveResponsible(id, rules)
    assert(memberIds.has(responsibleId), 'El responsable de la absorción debe estar activo.')
    return responsibleId
  }

  if (tipoBase === 'PRESTAMO_INFORMAL') {
    const borrowerId = expense.beneficiarioId
    assert(memberIds.has(borrowerId), 'El beneficiario del préstamo debe ser un integrante válido.')
    assert(pagadores.length === 1, 'Un préstamo informal debe tener un único prestamista.')
    let debtorId = borrowerId
    if (expense.aplicarAbsorcion) debtorId = assertActiveResponsible(borrowerId)
    if (debtorId !== pagadores[0].integranteId) {
      obligations.push({
        id: expense.id + ':ob:0',
        gastoId: expense.id,
        fecha: expense.fecha,
        deudorId: debtorId,
        acreedorId: pagadores[0].integranteId,
        montoCentavos: totalCents,
        origenDetalle: 'Préstamo informal',
      })
    }
    participantsSnapshot.push({
      tipo: 'integrante',
      integranteId: borrowerId,
      nombre: memberById.get(borrowerId).nombre,
      responsableId: debtorId,
      parteCentavos: totalCents,
      aplicarAbsorcion: Boolean(expense.aplicarAbsorcion),
    })
  } else {
    const participants = expense.participantes || []
    assert(participants.length > 0, 'Debe indicarse al menos un participante.')
    const shares = splitCents(totalCents, participants.length)
    const consumedByMember = new Map()
    const memberParticipants = participants
      .filter(participant => participant.tipo !== 'invitado')
      .map(participant => participant.integranteId)
    assert(memberParticipants.every(id => memberIds.has(id)), 'Un participante referencia un integrante inexistente.')
    assert(new Set(memberParticipants).size === memberParticipants.length, 'Un integrante no puede repetirse como participante del mismo gasto.')

    participants.forEach((participant, index) => {
      const share = shares[index]
      let responsibility
      if (participant.tipo === 'invitado') {
        const matchingRule = guestRules.find(rule =>
          (participant.reglaInvitadoId && rule.id === participant.reglaInvitadoId) ||
          (participant.etiqueta && rule.etiqueta === participant.etiqueta)
        )
        let absorberIds
        if (participant.absorbePorIds !== undefined) {
          absorberIds = participant.absorbePorIds
        } else if (matchingRule) {
          absorberIds = matchingRule.absorbePorIds
        } else if (context.configuracion && context.configuracion.reglaInvitadoPorDefecto === 'ABSORBE_RESPONSABLE_FIJO') {
          absorberIds = [context.configuracion.responsableInvitadosPorDefectoId]
        } else if (context.configuracion && context.configuracion.reglaInvitadoPorDefecto === 'DIVIDIR_ENTRE_PRESENTES') {
          absorberIds = []
        } else {
          throw new Error('Configura la regla de invitados o indica la excepción para este gasto.')
        }
        if (absorberIds.length > 0) {
          const resolved = absorberIds.map(id => {
            assert(memberIds.has(id), 'La regla de invitado referencia un integrante inexistente.')
            return assertActiveResponsible(id)
          })
          responsibility = distributeAcrossMembers(share, resolved)
        } else {
          const attendees = memberParticipants.map(id => assertActiveResponsible(id))
          responsibility = distributeAcrossMembers(share, attendees)
        }
        participantsSnapshot.push({
          tipo: 'invitado',
          etiqueta: participant.etiqueta || 'Invitado',
          reglaInvitadoId: participant.reglaInvitadoId || (matchingRule && matchingRule.id) || null,
          absorbePorIds: absorberIds.slice(),
          parteCentavos: share,
          responsables: responsibility,
        })
      } else {
        const integranteId = participant.integranteId
        assert(memberIds.has(integranteId), 'Un participante referencia un integrante inexistente.')
        const responsableId = assertActiveResponsible(integranteId)
        responsibility = [{ integranteId: responsableId, montoCentavos: share }]
        participantsSnapshot.push({
          tipo: 'integrante',
          integranteId,
          nombre: memberById.get(integranteId).nombre,
          responsableId,
          parteCentavos: share,
        })
      }

      for (const item of responsibility) {
        consumedByMember.set(item.integranteId, (consumedByMember.get(item.integranteId) || 0) + item.montoCentavos)
      }
    })

    const balances = new Map()
    for (const [memberId, amount] of consumedByMember) balances.set(memberId, (balances.get(memberId) || 0) - amount)
    for (const payer of pagadores) balances.set(payer.integranteId, (balances.get(payer.integranteId) || 0) + payer.montoCentavos)

    const debtors = [...balances].filter(([, amount]) => amount < 0).map(([id, amount]) => ({ id, remaining: -amount }))
    const creditors = [...balances].filter(([, amount]) => amount > 0).map(([id, amount]) => ({ id, remaining: amount }))
    let debtorIndex = 0
    let creditorIndex = 0
    while (debtorIndex < debtors.length && creditorIndex < creditors.length) {
      const debtor = debtors[debtorIndex]
      const creditor = creditors[creditorIndex]
      const amount = Math.min(debtor.remaining, creditor.remaining)
      obligations.push({
        id: expense.id + ':ob:' + obligations.length,
        gastoId: expense.id,
        fecha: expense.fecha,
        deudorId: debtor.id,
        acreedorId: creditor.id,
        montoCentavos: amount,
        origenDetalle: 'Parte compartida del gasto',
      })
      debtor.remaining -= amount
      creditor.remaining -= amount
      if (debtor.remaining === 0) debtorIndex++
      if (creditor.remaining === 0) creditorIndex++
    }
    assert(debtors.every(item => item.remaining === 0) && creditors.every(item => item.remaining === 0),
      'No se pudieron balancear los aportes y las partes del gasto.')
  }

  return {
    gasto: {
      id: expense.id,
      fecha: expense.fecha,
      descripcion: expense.descripcion || '',
      montoTotalCentavos: totalCents,
      categoriaId: expense.categoriaId || null,
      tipoBase,
      pagadores,
      participantesSnapshot: participantsSnapshot,
      beneficiarioId: expense.beneficiarioId || null,
      aplicarAbsorcion: Boolean(expense.aplicarAbsorcion),
      creadoEn: expense.creadoEn || new Date().toISOString(),
      actualizadoEn: new Date().toISOString(),
    },
    obligaciones: obligations,
  }
}

function calculateBalances(obligaciones, pagos) {
  const pairs = new Map()
  const ensurePair = (left, right) => {
    const [a, b] = [left, right].sort()
    const key = a + '\u0000' + b
    if (!pairs.has(key)) pairs.set(key, { a, b, obligaciones: [], pagos: [] })
    return pairs.get(key)
  }

  for (const obligation of obligaciones) ensurePair(obligation.deudorId, obligation.acreedorId).obligaciones.push(obligation)
  for (const payment of pagos) ensurePair(payment.deudorId, payment.acreedorId).pagos.push(payment)

  const deudas = []
  const saldos = {}
  for (const pair of pairs.values()) {
    const { a, b } = pair
    const fromAToB = pair.obligaciones
      .filter(item => item.deudorId === a)
      .reduce((sum, item) => sum + item.montoCentavos, 0)
    const fromBToA = pair.obligaciones
      .filter(item => item.deudorId === b)
      .reduce((sum, item) => sum + item.montoCentavos, 0)
    const paidAToB = pair.pagos
      .filter(item => item.deudorId === a)
      .reduce((sum, item) => sum + item.montoCentavos, 0)
    const paidBToA = pair.pagos
      .filter(item => item.deudorId === b)
      .reduce((sum, item) => sum + item.montoCentavos, 0)
    const net = fromAToB + paidBToA - fromBToA - paidAToB
    if (net === 0) continue

    const deudorId = net > 0 ? a : b
    const acreedorId = net > 0 ? b : a
    const amount = Math.abs(net)
    const charges = pair.obligaciones
      .filter(item => item.deudorId === deudorId && item.acreedorId === acreedorId)
      .sort((left, right) => right.fecha.localeCompare(left.fecha) || String(right.id).localeCompare(String(left.id)))
    let unallocated = amount
    let desdeCuando = null
    const movimientosPendientes = []
    for (const charge of charges) {
      if (unallocated <= 0) break
      const pending = Math.min(charge.montoCentavos, unallocated)
      movimientosPendientes.push({ ...charge, pendienteCentavos: pending })
      unallocated -= pending
      desdeCuando = charge.fecha
    }
    deudas.push({
      deudorId,
      acreedorId,
      montoCentavos: amount,
      desdeCuando,
      movimientosPendientes: movimientosPendientes.reverse(),
    })
    saldos[deudorId] = (saldos[deudorId] || 0) - amount
    saldos[acreedorId] = (saldos[acreedorId] || 0) + amount
  }
  return { deudas, saldos }
}

module.exports = {
  buildExpense,
  calculateBalances,
  resolveResponsible,
  assertDate,
  splitCents,
  toCents,
  validateAbsorptions,
}
