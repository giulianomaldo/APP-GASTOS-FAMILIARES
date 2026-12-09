const express = require('express')
const router = express.Router()
const db = require('../db')

router.get('/', async (_req, res) => {
  try {
    res.json(await db.getPayments())
  } catch (error) {
    console.error('[API] Error al obtener pagos:', error)
    res.status(500).json({ error: 'Error al obtener pagos' })
  }
})

router.post('/', async (req, res) => {
  try {
    const payment = await db.createPayment(req.body)
    res.status(201).json({ success: true, payment })
  } catch (error) {
    console.error('[API] Error al registrar el pago:', error)
    res.status(400).json({ error: error.message })
  }
})

module.exports = router
