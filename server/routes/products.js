const express = require('express')
const router = express.Router()
const db = require('../db')

// GET all products with filters
router.get('/', (req, res) => {
  try {
    const { search, category, stock_status } = req.query
    let sql = 'SELECT * FROM products WHERE 1=1'
    const params = []

    if (search && search.trim()) {
      sql += ' AND (LOWER(name) LIKE LOWER(?) OR LOWER(code) LIKE LOWER(?) OR LOWER(brand) LIKE LOWER(?) OR LOWER(description) LIKE LOWER(?))'
      const term = `%${search.trim()}%`
      params.push(term, term, term, term)
    }
    if (category && category.trim()) {
      sql += ' AND category = ?'
      params.push(category.trim())
    }
    if (stock_status === 'low') {
      sql += ' AND stock_quantity <= min_stock'
    } else if (stock_status === 'ok') {
      sql += ' AND stock_quantity > min_stock'
    } else if (stock_status === 'zero') {
      sql += ' AND stock_quantity = 0'
    }

    sql += ' ORDER BY category, name'
    const rows = db.prepare(sql).all(...params)
    res.json(rows)
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

// GET single product
router.get('/:code', (req, res) => {
  try {
    const row = db.prepare('SELECT * FROM products WHERE code = ?').get(req.params.code)
    if (!row) return res.status(404).json({ error: 'Producto no encontrado' })
    res.json(row)
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

// POST create product
router.post('/', (req, res) => {
  const { code, name, category, description, brand, unit, stock_quantity, min_stock, price, currency } = req.body
  if (!code || !code.trim()) return res.status(400).json({ error: 'El código es obligatorio' })
  if (!name || !name.trim()) return res.status(400).json({ error: 'El nombre es obligatorio' })
  if (!category || !category.trim()) return res.status(400).json({ error: 'La categoría es obligatoria' })

  const qty = parseFloat(stock_quantity) || 0
  const minQty = parseFloat(min_stock) || 0
  const prodPrice = parseFloat(price) || 0
  const prodCurrency = currency || 'ARS'

  try {
    const insertProduct = db.transaction(() => {
      db.prepare(`
        INSERT INTO products (code, name, category, description, brand, unit, stock_quantity, min_stock, price, currency)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        code.trim(), name.trim(), category.trim(),
        description || null, brand || null,
        unit || 'unidad', qty, minQty, prodPrice, prodCurrency
      )

      // Record initial stock as movement
      if (qty > 0) {
        db.prepare(`
          INSERT INTO stock_movements (product_code, type, quantity, reason)
          VALUES (?, 'entrada', ?, 'Stock inicial')
        `).run(code.trim(), qty)
      }
    })
    insertProduct()
    res.status(201).json({ code: code.trim(), name: name.trim() })
  } catch (err) {
    if (err.message.includes('UNIQUE') || err.message.includes('PRIMARY KEY')) {
      res.status(409).json({ error: `Ya existe un producto con el código "${code}"` })
    } else if (err.message.includes('FOREIGN KEY')) {
      res.status(400).json({ error: `La categoría "${category}" no existe` })
    } else {
      res.status(500).json({ error: err.message })
    }
  }
})

// PUT update product (not stock quantity — that's done via movements)
router.put('/:code', (req, res) => {
  const { name, category, description, brand, unit, min_stock, price, currency } = req.body
  const { code } = req.params
  try {
    const info = db.prepare(`
      UPDATE products
      SET name = ?, category = ?, description = ?, brand = ?, unit = ?, min_stock = ?,
          price = ?, currency = ?, updated_at = datetime('now', 'localtime')
      WHERE code = ?
    `).run(name, category, description || null, brand || null, unit, parseFloat(min_stock) || 0, parseFloat(price) || 0, currency || 'ARS', code)

    if (info.changes === 0) return res.status(404).json({ error: 'Producto no encontrado' })
    res.json({ success: true })
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

// DELETE product
router.delete('/:code', (req, res) => {
  try {
    // CASCADE on stock_movements, but let's be explicit
    const del = db.transaction(() => {
      db.prepare('DELETE FROM stock_movements WHERE product_code = ?').run(req.params.code)
      db.prepare('DELETE FROM products WHERE code = ?').run(req.params.code)
    })
    del()
    res.json({ success: true })
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

module.exports = router
