const express = require('express')
const router = express.Router()
const db = require('../db')

// GET movements — optional filters: product_code, type, limit
router.get('/', (req, res) => {
  try {
    const { product_code, type, limit } = req.query
    let sql = `
      SELECT m.id, m.product_code, p.name AS product_name, p.category,
             m.type, m.quantity, m.reason, m.notes, m.created_at
      FROM stock_movements m
      JOIN products p ON m.product_code = p.code
      WHERE 1=1
    `
    const params = []

    if (product_code) { sql += ' AND m.product_code = ?'; params.push(product_code) }
    if (type)         { sql += ' AND m.type = ?';         params.push(type) }

    sql += ' ORDER BY m.created_at DESC'

    if (limit) { sql += ' LIMIT ?'; params.push(parseInt(limit)) }

    res.json(db.prepare(sql).all(...params))
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

// POST register a stock movement (entrada or salida)
router.post('/', (req, res) => {
  const { product_code, type, quantity, reason, notes } = req.body

  if (!product_code) return res.status(400).json({ error: 'Código de producto requerido' })
  if (!type || !['entrada', 'salida'].includes(type)) return res.status(400).json({ error: 'Tipo debe ser "entrada" o "salida"' })
  const qty = parseFloat(quantity)
  if (!qty || qty <= 0) return res.status(400).json({ error: 'La cantidad debe ser mayor a 0' })

  try {
    const product = db.prepare('SELECT * FROM products WHERE code = ?').get(product_code)
    if (!product) return res.status(404).json({ error: 'Producto no encontrado' })

    if (type === 'salida' && product.stock_quantity < qty) {
      return res.status(400).json({
        error: `Stock insuficiente. Stock actual: ${product.stock_quantity} ${product.unit}`
      })
    }

    const delta = type === 'entrada' ? qty : -qty

    const tx = db.transaction(() => {
      db.prepare(`
        INSERT INTO stock_movements (product_code, type, quantity, reason, notes)
        VALUES (?, ?, ?, ?, ?)
      `).run(product_code, type, qty, reason || null, notes || null)

      db.prepare(`
        UPDATE products
        SET stock_quantity = stock_quantity + ?,
            updated_at = datetime('now', 'localtime')
        WHERE code = ?
      `).run(delta, product_code)
    })
    tx()

    const updated = db.prepare('SELECT stock_quantity FROM products WHERE code = ?').get(product_code)
    res.status(201).json({ success: true, new_stock: updated.stock_quantity })
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

module.exports = router
