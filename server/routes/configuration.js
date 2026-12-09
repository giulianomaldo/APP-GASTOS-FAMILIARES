const express = require('express')
const router = express.Router()
const db = require('../db')

router.get('/', async (_req, res) => {
  try {
    res.json(await db.getConfiguration())
  } catch (error) {
    console.error('[API] Error al obtener la configuración:', error)
    res.status(500).json({ error: 'Error al obtener la configuración' })
  }
})

router.put('/', async (req, res) => {
  try {
    await db.saveConfiguration(req.body)
    res.json({ success: true, configuration: await db.getConfiguration() })
  } catch (error) {
    console.error('[API] Error al guardar la configuración:', error)
    res.status(400).json({ error: error.message })
  }
})

module.exports = router
