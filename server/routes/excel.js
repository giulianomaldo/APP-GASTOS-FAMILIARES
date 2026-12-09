const express = require('express')
const router = express.Router()
const db = require('../db')
const { buildWorkbook } = require('../services/excelExport')

router.get('/export', async (_req, res) => {
  try {
    const [snapshot, configuration] = await Promise.all([
      db.getSnapshot(),
      db.getConfiguration(),
    ])
    const buffer = buildWorkbook(snapshot, configuration)
    const filename = `gastos_${new Date().toISOString().slice(0, 10)}.xlsx`

    res.set({
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': `attachment; filename="${filename}"`,
      'Content-Length': buffer.length,
    })
    res.send(buffer)
  } catch (error) {
    console.error('[API] Error al exportar gastos:', error)
    res.status(500).json({ error: 'No se pudo generar la exportación de gastos.' })
  }
})

router.post('/import', (_req, res) => {
  res.status(400).json({ error: 'La importación desde Excel no está disponible.' })
})

module.exports = router
