const fs = require('fs')
const path = require('path')
const crypto = require('crypto')
const { app } = require('electron')
const ledger = require('./services/ledger')

const userDataPath = app ? app.getPath('userData') : path.join(__dirname, '../test_data')
const dbPath = process.env.GASTOS_DB_PATH || path.join(userDataPath, 'gastos_familiares.json')
const SCHEMA_VERSION = 2
const LEGACY_TRANSFER_CONCEPT = '💸 Transferencia / Devolución'

if (!fs.existsSync(path.dirname(dbPath))) fs.mkdirSync(path.dirname(dbPath), { recursive: true })

function clone(value) {
  return JSON.parse(JSON.stringify(value))
}

function emptyData() {
  return {
    schemaVersion: SCHEMA_VERSION,
    configuracion: {
      onboardingCompletado: false,
      moneda: null,
      reglaInvitadoPorDefecto: null,
      responsableInvitadosPorDefectoId: null,
    },
    integrantes: [],
    reglasAbsorcion: [],
    reglasInvitado: [],
    categorias: [],
    gastos: [],
    obligaciones: [],
    pagos: [],
  }
}

function atomicWrite(data) {
  const tempPath = dbPath + '.' + process.pid + '.' + crypto.randomUUID() + '.tmp'
  let descriptor
  try {
    descriptor = fs.openSync(tempPath, 'wx')
    fs.writeFileSync(descriptor, JSON.stringify(data, null, 2), 'utf8')
    fs.fsyncSync(descriptor)
    fs.closeSync(descriptor)
    descriptor = undefined
    fs.renameSync(tempPath, dbPath)
  } catch (error) {
    if (descriptor !== undefined) fs.closeSync(descriptor)
    try {
      if (fs.existsSync(tempPath)) fs.unlinkSync(tempPath)
    } catch (cleanupError) {
      console.error('[DB] No se pudo limpiar el archivo temporal:', cleanupError)
    }
    throw error
  }
}

function legacyNames(data) {
  const names = new Set()
  for (const name of data.integrantes || []) {
    if (typeof name === 'string' && name.trim()) names.add(name.trim())
  }
  for (const gasto of data.gastos || []) {
    const payers = Array.isArray(gasto.pagado_por) ? gasto.pagado_por : [gasto.pagado_por]
    for (const name of payers) if (typeof name === 'string' && name.trim()) names.add(name.trim())
    for (const name of gasto.involucrados || []) if (typeof name === 'string' && name.trim()) names.add(name.trim())
  }
  return [...names]
}

function migrateLegacy(data) {
  const migrated = emptyData()
  const names = legacyNames(data)
  const idsByName = new Map()
  migrated.integrantes = names.map(name => {
    const id = 'legacy-' + crypto.randomUUID()
    idsByName.set(name, id)
    return { id, nombre: name, esPermanente: true, activo: true }
  })

  const historicalExpenses = (data.gastos || []).filter(gasto => gasto.concepto !== LEGACY_TRANSFER_CONCEPT)
  if (historicalExpenses.length > 0) {
    migrated.categorias.push({
      id: 'legacy-historico',
      nombre: 'Gastos históricos',
      tipoBase: 'COMPRAS',
      activa: false,
    })
  }

  for (const [index, oldExpense] of (data.gastos || []).entries()) {
    const payers = Array.isArray(oldExpense.pagado_por) ? oldExpense.pagado_por : [oldExpense.pagado_por]
    const payerIds = payers.filter(name => idsByName.has(name)).map(name => idsByName.get(name))
    const participantNames = Array.isArray(oldExpense.involucrados) && oldExpense.involucrados.length > 0
      ? oldExpense.involucrados
      : names
    const cents = Math.round(Number(oldExpense.monto) * 100)
    if (!Number.isSafeInteger(cents) || cents <= 0 || payerIds.length === 0) {
      throw new Error('No se migró el archivo anterior: hay un gasto con monto o pagador inválido.')
    }
    try {
      ledger.assertDate(oldExpense.fecha, 'La fecha del gasto anterior')
    } catch (error) {
      throw new Error('No se migró el archivo anterior: ' + error.message)
    }
    const migratedId = 'legacy-' + String(oldExpense.id === undefined ? index : oldExpense.id) + '-' + index

    if (oldExpense.concepto === LEGACY_TRANSFER_CONCEPT &&
      payerIds.length === 1 && participantNames.length === 1 && idsByName.has(participantNames[0])) {
      migrated.pagos.push({
        id: 'legacy-payment-' + migratedId,
        fecha: oldExpense.fecha,
        deudorId: idsByName.get(participantNames[0]),
        acreedorId: payerIds[0],
        montoCentavos: cents,
        nota: 'Transferencia migrada desde el formato anterior',
      })
      continue
    }

    const normalized = ledger.buildExpense({
      id: 'legacy-expense-' + migratedId,
      fecha: oldExpense.fecha,
      descripcion: oldExpense.concepto || '',
      montoTotalCentavos: cents,
      tipoBase: 'COMPRAS',
      categoriaId: historicalExpenses.length > 0 ? 'legacy-historico' : null,
      pagadores: payerIds.map(integranteId => ({ integranteId })),
      participantes: participantNames
        .filter(name => idsByName.has(name))
        .map(name => ({ tipo: 'integrante', integranteId: idsByName.get(name) })),
      creadoEn: oldExpense.creado_en,
    }, migrated)
    migrated.gastos.push(normalized.gasto)
    migrated.obligaciones.push(...normalized.obligaciones)
  }
  return migrated
}

function loadData() {
  if (!fs.existsSync(dbPath)) {
    const initial = emptyData()
    atomicWrite(initial)
    return initial
  }

  let parsed
  try {
    parsed = JSON.parse(fs.readFileSync(dbPath, 'utf8'))
  } catch (error) {
    throw new Error('No se pudo leer el archivo de datos JSON. Se conserva el archivo original: ' + error.message)
  }
  if (parsed.schemaVersion === SCHEMA_VERSION) return parsed
  if (Number.isInteger(parsed.schemaVersion) && parsed.schemaVersion > SCHEMA_VERSION) {
    throw new Error('El archivo de datos pertenece a una versión más reciente y no se modificará.')
  }

  const migrated = migrateLegacy(parsed)
  atomicWrite(migrated)
  return migrated
}

let data = loadData()
let writeQueue = Promise.resolve()

function serialized(operation) {
  const result = writeQueue.then(operation)
  writeQueue = result.catch(() => {})
  return result
}

function transact(mutator) {
  return serialized(async () => {
    const draft = clone(data)
    const result = await mutator(draft)
    atomicWrite(draft)
    data = draft
    return result === undefined ? undefined : clone(result)
  })
}

function read(selector) {
  return serialized(() => clone(selector(data)))
}

function newId(prefix) {
  return prefix + '-' + crypto.randomUUID()
}

function contextOf(state) {
  return {
    configuracion: state.configuracion,
    integrantes: state.integrantes,
    reglasAbsorcion: state.reglasAbsorcion,
    reglasInvitado: state.reglasInvitado,
    categorias: state.categorias,
  }
}

module.exports = {
  getPath: () => dbPath,
  getSnapshot: () => read(state => state),
  getConfiguration: () => read(state => ({
    configuracion: state.configuracion,
    integrantes: state.integrantes,
    reglasAbsorcion: state.reglasAbsorcion,
    reglasInvitado: state.reglasInvitado,
    categorias: state.categorias,
  })),
  saveConfiguration: configuration => transact(state => {
    const members = configuration.integrantes || []
    const categories = configuration.categorias || []
    const memberIds = new Set()
    const names = new Set()
    for (const member of members) {
      if (!member.id || !member.nombre || !member.nombre.trim()) throw new Error('Cada integrante debe tener ID y nombre.')
      if (memberIds.has(member.id)) throw new Error('Los IDs de integrantes deben ser únicos.')
      if (names.has(member.nombre.trim().toLocaleLowerCase())) throw new Error('Los nombres de integrantes deben ser únicos.')
      memberIds.add(member.id)
      names.add(member.nombre.trim().toLocaleLowerCase())
    }
    const absorptionRules = configuration.reglasAbsorcion || []
    ledger.validateAbsorptions(members, absorptionRules)
    const categoryIds = new Set()
    for (const category of categories) {
      if (!category.id || !category.nombre || !category.nombre.trim()) throw new Error('Cada categoría debe tener ID y nombre.')
      if (categoryIds.has(category.id)) throw new Error('Los IDs de categorías deben ser únicos.')
      if (!['COMPRAS', 'SERVICIOS', 'PRESTAMO_INFORMAL'].includes(category.tipoBase)) throw new Error('Tipo de categoría no válido.')
      categoryIds.add(category.id)
    }
    const guestRules = configuration.reglasInvitado || []
    for (const rule of guestRules) {
      if (!rule.id || !rule.etiqueta || !rule.etiqueta.trim()) throw new Error('Cada regla de invitado debe tener ID y etiqueta.')
      if (!Array.isArray(rule.absorbePorIds) || rule.absorbePorIds.some(id => !memberIds.has(id))) {
        throw new Error('La regla de invitado referencia un integrante inexistente.')
      }
    }
    const retainedMemberIds = new Set(members.map(member => member.id))
    for (const payment of state.pagos) {
      if (!retainedMemberIds.has(payment.deudorId) || !retainedMemberIds.has(payment.acreedorId)) {
        throw new Error('Los integrantes vinculados a pagos deben conservarse y darse de baja de forma lógica.')
      }
    }
    for (const expense of state.gastos) {
      const historicalMemberIds = [
        ...expense.pagadores.map(payer => payer.integranteId),
        ...expense.participantesSnapshot.flatMap(participant =>
          participant.tipo === 'invitado'
            ? (participant.responsables || []).map(item => item.integranteId)
            : [participant.integranteId, participant.responsableId].filter(Boolean)
        ),
        ...state.obligaciones.filter(item => item.gastoId === expense.id)
          .flatMap(item => [item.deudorId, item.acreedorId]),
      ]
      if (historicalMemberIds.some(id => !retainedMemberIds.has(id))) {
        throw new Error('Los integrantes con historial deben conservarse y darse de baja de forma lógica.')
      }
    }
    const retainedCategoryIds = new Set(categories.map(category => category.id))
    if (state.gastos.some(expense => expense.categoriaId && !retainedCategoryIds.has(expense.categoriaId))) {
      throw new Error('Las categorías con historial deben conservarse, aunque se desactiven.')
    }
    const defaultGuestMember = configuration.configuracion &&
      configuration.configuracion.responsableInvitadosPorDefectoId
    const guestPolicy = configuration.configuracion && configuration.configuracion.reglaInvitadoPorDefecto
    if (guestPolicy !== null && guestPolicy !== undefined &&
      !['DIVIDIR_ENTRE_PRESENTES', 'ABSORBE_RESPONSABLE_FIJO'].includes(guestPolicy)) {
      throw new Error('La regla predeterminada de invitados no es válida.')
    }
    if (defaultGuestMember && !retainedMemberIds.has(defaultGuestMember)) {
      throw new Error('El responsable predeterminado de invitados debe ser un integrante configurado.')
    }
    if (guestPolicy === 'ABSORBE_RESPONSABLE_FIJO' && !defaultGuestMember) {
      throw new Error('Debe indicar quién absorbe los gastos de invitados.')
    }
    if (guestPolicy === 'DIVIDIR_ENTRE_PRESENTES' && defaultGuestMember) {
      throw new Error('La regla de dividir entre presentes no necesita un responsable fijo.')
    }
    const onboardingCompleted = configuration.configuracion
      ? Boolean(configuration.configuracion.onboardingCompletado)
      : true
    const currencyCode = String((configuration.configuracion || {}).moneda || '').trim().toUpperCase()
    if (onboardingCompleted) {
      if (!/^[A-Z]{3}$/.test(currencyCode)) {
        throw new Error('Configura un código de moneda ISO 4217 válido de tres letras.')
      }
      try {
        new Intl.NumberFormat(undefined, { style: 'currency', currency: currencyCode })
      } catch {
        throw new Error('Configura un código de moneda ISO 4217 válido de tres letras.')
      }
    }
    if (onboardingCompleted && members.filter(member => member.activo !== false && member.esPermanente !== false).length === 0) {
      throw new Error('La configuración debe incluir al menos un integrante permanente activo.')
    }
    if (onboardingCompleted && categories.length === 0) {
      throw new Error('La configuración debe incluir al menos una categoría de gastos.')
    }
    if (onboardingCompleted && !guestPolicy) {
      throw new Error('Debe elegirse una regla predeterminada para los invitados.')
    }
    state.configuracion = {
      ...state.configuracion,
      ...(configuration.configuracion || {}),
      ...(currencyCode ? { moneda: currencyCode } : {}),
      onboardingCompletado: onboardingCompleted,
    }
    state.integrantes = members.map(member => ({ ...member, nombre: member.nombre.trim() }))
    state.reglasAbsorcion = absorptionRules
    state.reglasInvitado = guestRules
    state.categorias = categories.map(category => ({ ...category, nombre: category.nombre.trim() }))
  }),
  getMembers: () => read(state => state.integrantes),
  addMember: nombre => transact(state => {
    const normalized = String(nombre || '').trim()
    if (!normalized) throw new Error('Nombre de integrante requerido.')
    if (state.integrantes.some(member => member.nombre.toLocaleLowerCase() === normalized.toLocaleLowerCase())) return false
    state.integrantes.push({ id: newId('member'), nombre: normalized, esPermanente: true, activo: true })
    return true
  }),
  getExpenses: () => read(state => state.gastos.slice().sort((a, b) => b.fecha.localeCompare(a.fecha))),
  createExpense: expense => transact(state => {
    if (!state.configuracion.onboardingCompletado) {
      throw new Error('Completa la configuración inicial antes de cargar gastos.')
    }
    const id = expense.id || newId('expense')
    const built = ledger.buildExpense({ ...expense, id }, contextOf(state))
    state.gastos.push(built.gasto)
    state.obligaciones.push(...built.obligaciones)
    return built.gasto
  }),
  previewExpense: expense => read(state => {
    if (!state.configuracion.onboardingCompletado) {
      throw new Error('Completa la configuración inicial antes de cargar gastos.')
    }
    return ledger.buildExpense({ ...expense, id: 'preview' }, contextOf(state))
  }),
  updateExpense: (id, expense) => transact(state => {
    const index = state.gastos.findIndex(item => item.id === id)
    if (index < 0) return null
    const current = state.gastos[index]
    const built = ledger.buildExpense({
      ...expense,
      id: current.id,
      creadoEn: current.creadoEn,
      fecha: expense.fecha || current.fecha,
    }, { ...contextOf(state), allowInactive: true })
    state.gastos[index] = built.gasto
    state.obligaciones = state.obligaciones.filter(item => item.gastoId !== id).concat(built.obligaciones)
    return true
  }),
  deleteExpense: id => transact(state => {
    const expense = state.gastos.find(item => item.id === id)
    if (!expense) return false
    const expenseObligations = state.obligaciones.filter(item => item.gastoId === id)
    const affectedPairs = new Set(expenseObligations.map(item => [item.deudorId, item.acreedorId].sort().join('\u0000')))
    if (state.pagos.some(payment => affectedPairs.has([payment.deudorId, payment.acreedorId].sort().join('\u0000')))) {
      throw new Error('No se puede eliminar este gasto porque ya existen pagos entre sus integrantes.')
    }
    state.gastos = state.gastos.filter(item => item.id !== id)
    state.obligaciones = state.obligaciones.filter(item => item.gastoId !== id)
    return true
  }),
  createPayment: payment => transact(state => {
    const amount = ledger.toCents(payment.monto, payment.montoCentavos)
    ledger.assertDate(payment.fecha, 'La fecha del pago')
    if (!payment.deudorId || !payment.acreedorId || payment.deudorId === payment.acreedorId) {
      throw new Error('El deudor y acreedor deben ser integrantes distintos.')
    }
    if (!state.integrantes.some(member => member.id === payment.deudorId) ||
      !state.integrantes.some(member => member.id === payment.acreedorId)) {
      throw new Error('El pago referencia un integrante inexistente.')
    }
    const current = ledger.calculateBalances(state.obligaciones, state.pagos).deudas
      .find(debt => debt.deudorId === payment.deudorId && debt.acreedorId === payment.acreedorId)
    if (!current || amount > current.montoCentavos) throw new Error('El pago supera la deuda pendiente entre estos integrantes.')
    const saved = {
      id: newId('payment'),
      fecha: payment.fecha,
      deudorId: payment.deudorId,
      acreedorId: payment.acreedorId,
      montoCentavos: amount,
      nota: payment.nota || '',
      creadoEn: new Date().toISOString(),
    }
    state.pagos.push(saved)
    return saved
  }),
  getPayments: () => read(state => state.pagos),
  deletePayment: id => transact(state => {
    const previousLength = state.pagos.length
    state.pagos = state.pagos.filter(payment => payment.id !== id)
    return state.pagos.length !== previousLength
  }),
  getBalances: () => read(state => ({
    ...ledger.calculateBalances(state.obligaciones, state.pagos),
    obligaciones: state.obligaciones,
    pagos: state.pagos,
  })),
  resetLedger: () => transact(state => {
    state.gastos = []
    state.obligaciones = []
    state.pagos = []
    return true
  }),
}
