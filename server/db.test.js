const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('fs')
const os = require('os')
const path = require('path')

function loadIsolatedDatabase(databasePath) {
  process.env.GASTOS_DB_PATH = databasePath
  const modulePath = require.resolve('./db')
  delete require.cache[modulePath]
  return require('./db')
}

test('inicializa sin familia preconfigurada y serializa escrituras concurrentes', async () => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'gastos-db-'))
  const databasePath = path.join(directory, 'store.json')
  const previousPath = process.env.GASTOS_DB_PATH
  try {
    const db = loadIsolatedDatabase(databasePath)
    const initial = await db.getSnapshot()
    assert.equal(initial.configuracion.onboardingCompletado, false)
    assert.deepEqual(initial.integrantes, [])

    await Promise.all(Array.from({ length: 20 }, (_, index) => db.addMember('Persona ' + index)))
    const result = await db.getSnapshot()
    assert.equal(result.integrantes.length, 20)
    assert.equal(JSON.parse(fs.readFileSync(databasePath, 'utf8')).integrantes.length, 20)
  } finally {
    delete require.cache[require.resolve('./db')]
    if (previousPath === undefined) delete process.env.GASTOS_DB_PATH
    else process.env.GASTOS_DB_PATH = previousPath
    fs.rmSync(directory, { recursive: true, force: true })
  }
})

test('migra el formato anterior preservando integrantes, gastos y transferencias', async () => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'gastos-migration-'))
  const databasePath = path.join(directory, 'store.json')
  const previousPath = process.env.GASTOS_DB_PATH
  try {
    fs.writeFileSync(databasePath, JSON.stringify({
      integrantes: ['Ana', 'Luis'],
      nextId: 3,
      gastos: [
        { id: 1, fecha: '2026-01-01', concepto: 'Almacén', monto: 10, pagado_por: ['Ana'], involucrados: ['Ana', 'Luis'] },
        { id: 2, fecha: '2026-01-02', concepto: '💸 Transferencia / Devolución', monto: 2, pagado_por: ['Ana'], involucrados: ['Luis'] },
      ],
    }))
    const db = loadIsolatedDatabase(databasePath)
    const migrated = await db.getSnapshot()
    assert.equal(migrated.schemaVersion, 2)
    assert.equal(migrated.integrantes.length, 2)
    assert.equal(migrated.gastos.length, 1)
    assert.equal(migrated.pagos.length, 1)
    assert.equal(migrated.configuracion.onboardingCompletado, false)
    assert.deepEqual(migrated.reglasAbsorcion, [])
  } finally {
    delete require.cache[require.resolve('./db')]
    if (previousPath === undefined) delete process.env.GASTOS_DB_PATH
    else process.env.GASTOS_DB_PATH = previousPath
    fs.rmSync(directory, { recursive: true, force: true })
  }
})

test('cambios posteriores de reglas no reescriben el snapshot ni la obligación histórica', async () => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'gastos-snapshot-'))
  const databasePath = path.join(directory, 'store.json')
  const previousPath = process.env.GASTOS_DB_PATH
  try {
    const db = loadIsolatedDatabase(databasePath)
    const baseConfig = {
      configuracion: { onboardingCompletado: true, reglaInvitadoPorDefecto: 'DIVIDIR_ENTRE_PRESENTES' },
      integrantes: ['a', 'b', 'c'].map(id => ({ id, nombre: id.toUpperCase(), activo: true })),
      reglasAbsorcion: [],
      reglasInvitado: [{ id: 'guest-rule', etiqueta: 'Amiga', absorbePorIds: ['b'] }],
      categorias: [{ id: 'food', nombre: 'Comida', tipoBase: 'COMPRAS', activa: true }],
    }
    await db.saveConfiguration(baseConfig)
    const created = await db.createExpense({
      fecha: '2026-03-01',
      descripcion: 'Cena',
      montoTotalCentavos: 100,
      categoriaId: 'food',
      tipoBase: 'COMPRAS',
      pagadores: [{ integranteId: 'a' }],
      participantes: [
        { tipo: 'integrante', integranteId: 'a' },
        { tipo: 'invitado', etiqueta: 'Amiga', reglaInvitadoId: 'guest-rule' },
      ],
    })
    const initialSnapshot = created.participantesSnapshot.find(item => item.tipo === 'invitado')
    assert.equal(initialSnapshot.responsables[0].integranteId, 'b')

    await db.saveConfiguration({
      ...baseConfig,
      reglasInvitado: [{ id: 'guest-rule', etiqueta: 'Amiga', absorbePorIds: ['c'] }],
    })
    const afterEdit = await db.getSnapshot()
    const persistedSnapshot = afterEdit.gastos[0].participantesSnapshot.find(item => item.tipo === 'invitado')
    assert.equal(persistedSnapshot.responsables[0].integranteId, 'b')
    assert.equal(afterEdit.obligaciones[0].deudorId, 'b')
  } finally {
    delete require.cache[require.resolve('./db')]
    if (previousPath === undefined) delete process.env.GASTOS_DB_PATH
    else process.env.GASTOS_DB_PATH = previousPath
    fs.rmSync(directory, { recursive: true, force: true })
  }
})

test('si una migración encuentra un registro inválido conserva intacto el JSON anterior', () => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'gastos-bad-migration-'))
  const databasePath = path.join(directory, 'store.json')
  const previousPath = process.env.GASTOS_DB_PATH
  const original = JSON.stringify({
    integrantes: ['Ana'],
    gastos: [{ id: 1, fecha: '2026-01-01', concepto: 'Error', monto: 0, pagado_por: ['Ana'], involucrados: ['Ana'] }],
  })
  try {
    fs.writeFileSync(databasePath, original)
    assert.throws(() => loadIsolatedDatabase(databasePath), /monto o pagador inválido/)
    assert.equal(fs.readFileSync(databasePath, 'utf8'), original)
  } finally {
    delete require.cache[require.resolve('./db')]
    if (previousPath === undefined) delete process.env.GASTOS_DB_PATH
    else process.env.GASTOS_DB_PATH = previousPath
    fs.rmSync(directory, { recursive: true, force: true })
  }
})
