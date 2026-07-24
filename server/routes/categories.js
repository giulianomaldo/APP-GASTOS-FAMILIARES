const express = require('express')
const router = express.Router()
const db = require('../db')

// GET all categories
router.get('/', (_req, res) => {
  try {
    const rows = db.prepare('SELECT * FROM categories ORDER BY name').all()
    res.json(rows)
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

// POST create category
router.post('/', (req, res) => {
  const { name, description } = req.body
  if (!name || !name.trim()) return res.status(400).json({ error: 'El nombre es obligatorio' })
  try {
    db.prepare('INSERT INTO categories (name, description) VALUES (?, ?)').run(name.trim(), description || null)
    res.status(201).json({ name: name.trim(), description: description || null })
  } catch (err) {
    if (err.message.includes('UNIQUE') || err.message.includes('PRIMARY KEY')) {
      res.status(409).json({ error: 'Ya existe una categoría con ese nombre' })
    } else {
      res.status(500).json({ error: err.message })
    }
  }
})

// PUT update category description
router.put('/:name', (req, res) => {
  const { description } = req.body
  try {
    db.prepare('UPDATE categories SET description = ? WHERE name = ?').run(description || null, req.params.name)
    res.json({ success: true })
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

// DELETE category
router.delete('/:name', (req, res) => {
  try {
    const inUse = db.prepare('SELECT COUNT(*) as c FROM products WHERE category = ?').get(req.params.name)
    if (inUse.c > 0) {
      return res.status(409).json({ error: `No se puede eliminar: hay ${inUse.c} producto(s) usando esta categoría` })
    }
    db.prepare('DELETE FROM categories WHERE name = ?').run(req.params.name)
    res.json({ success: true })
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

module.exports = router
