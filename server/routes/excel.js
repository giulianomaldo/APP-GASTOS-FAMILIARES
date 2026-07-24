const express = require('express')
const router = express.Router()
const db = require('../db')
const XLSX = require('xlsx')

// ─── EXPORT ───────────────────────────────────────────────────────────────────

router.get('/export', (_req, res) => {
  try {
    const products  = db.prepare('SELECT * FROM products ORDER BY category, brand, name').all()
    const movements = db.prepare(`
      SELECT m.id, m.product_code, p.name AS product_name, p.brand, p.category,
             m.type, m.quantity, m.reason, m.notes, m.created_at
      FROM stock_movements m
      JOIN products p ON m.product_code = p.code
      ORDER BY m.created_at DESC
    `).all()

    const wb = XLSX.utils.book_new()

    // ── Hoja 1: Stock Actual ──────────────────────────────────────────────────
    const stockRows = products.map(p => ({
      'Categoría':       p.category,
      'Marca':           p.brand        || '',
      'Nombre / Modelo': p.name,
      'Descripción':     p.description  || '',
      'Stock Actual':    p.stock_quantity,
      'Stock Mínimo':    p.min_stock,
      'Unidad':          p.unit,
      'Precio':          p.price > 0 ? p.price : '',
      'Moneda':          p.currency,
      'Código (SKU)':    p.code,
    }))

    const ws1 = XLSX.utils.json_to_sheet(stockRows)

    // Ancho de columnas
    ws1['!cols'] = [
      { wch: 20 }, // Categoría
      { wch: 16 }, // Marca
      { wch: 30 }, // Nombre / Modelo
      { wch: 30 }, // Descripción
      { wch: 13 }, // Stock Actual
      { wch: 13 }, // Stock Mínimo
      { wch: 10 }, // Unidad
      { wch: 12 }, // Precio
      { wch: 10 }, // Moneda
      { wch: 22 }, // Código (SKU)
    ]

    XLSX.utils.book_append_sheet(wb, ws1, 'Stock Actual')

    // ── Hoja 2: Historial de Movimientos ─────────────────────────────────────
    const movRows = movements.map(m => ({
      'Fecha':           m.created_at,
      'Tipo':            m.type === 'entrada' ? '▲ Entrada' : '▼ Salida',
      'Categoría':       m.category,
      'Marca':           m.brand         || '',
      'Producto':        m.product_name,
      'Cantidad':        m.quantity,
      'Motivo':          m.reason        || '',
      'Notas':           m.notes         || '',
      'Código (SKU)':    m.product_code,
    }))

    const ws2 = XLSX.utils.json_to_sheet(movRows)
    ws2['!cols'] = [
      { wch: 20 }, // Fecha
      { wch: 12 }, // Tipo
      { wch: 20 }, // Categoría
      { wch: 16 }, // Marca
      { wch: 30 }, // Producto
      { wch: 10 }, // Cantidad
      { wch: 20 }, // Motivo
      { wch: 30 }, // Notas
      { wch: 22 }, // Código
    ]

    XLSX.utils.book_append_sheet(wb, ws2, 'Historial Movimientos')

    const buffer   = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' })
    const filename = `stock_${new Date().toISOString().slice(0, 10)}.xlsx`

    res.set({
      'Content-Type':        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': `attachment; filename="${filename}"`,
      'Content-Length':      buffer.length,
    })
    res.send(buffer)
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})


// ─── IMPORT ───────────────────────────────────────────────────────────────────
// Accepts { fileBase64: "..." } — the React frontend sends the file as base64

router.post('/import', (req, res) => {
  const { fileBase64 } = req.body
  if (!fileBase64) return res.status(400).json({ error: 'No se recibió archivo' })

  try {
    const buffer = Buffer.from(fileBase64, 'base64')
    const wb = XLSX.read(buffer, { type: 'buffer' })

    // Use first sheet
    const ws = wb.Sheets[wb.SheetNames[0]]
    const rows = XLSX.utils.sheet_to_json(ws)

    if (!rows.length) return res.status(400).json({ error: 'El archivo está vacío o no tiene datos válidos' })

    const results = { created: 0, updated: 0, skipped: 0, errors: [] }

    const importTx = db.transaction(() => {
      for (const row of rows) {
        // Flexible column mapping (accepts Spanish and English headers)
        const code     = String(row['Código'] || row['Codigo'] || row['code'] || row['SKU'] || '').trim()
        const name     = String(row['Nombre'] || row['nombre'] || row['name'] || '').trim()
        const category = String(row['Categoría'] || row['Categoria'] || row['category'] || 'Otros').trim()
        const brand    = String(row['Marca'] || row['brand'] || '').trim() || null
        const unit     = String(row['Unidad'] || row['unit'] || 'unidad').trim()
        const qty      = parseFloat(row['Stock Actual'] || row['stock_quantity'] || row['stock'] || row['cantidad'] || 0)
        const minQty   = parseFloat(row['Stock Mínimo'] || row['Stock Minimo'] || row['min_stock'] || 0)
        const description = String(row['Descripción'] || row['Descripcion'] || row['description'] || '').trim() || null
        const price    = parseFloat(row['Precio'] || row['price'] || 0)
        const currency = String(row['Moneda'] || row['currency'] || 'ARS').trim().toUpperCase()

        if (!code && !name) { results.skipped++; continue }

        const finalCode = code || name.toLowerCase().replace(/[^a-z0-9]/g, '-').substring(0, 40)

        try {
          // Ensure category exists
          db.prepare('INSERT OR IGNORE INTO categories (name) VALUES (?)').run(category)

          const existing = db.prepare('SELECT * FROM products WHERE code = ?').get(finalCode)

          if (existing) {
            // Update stock if different
            const diff = qty - existing.stock_quantity
            if (Math.abs(diff) >= 0.001) {
              const mvType = diff > 0 ? 'entrada' : 'salida'
              db.prepare(`
                INSERT INTO stock_movements (product_code, type, quantity, reason)
                VALUES (?, ?, ?, 'Importación Excel')
              `).run(finalCode, mvType, Math.abs(diff))
              db.prepare(`
                UPDATE products
                SET stock_quantity = ?, min_stock = ?, brand = ?,
                    description = ?, price = ?, currency = ?, updated_at = datetime('now', 'localtime')
                WHERE code = ?
              `).run(qty, minQty, brand, description, price, currency, finalCode)
            } else {
              // Update metadata even if stock didn't change
              db.prepare(`
                UPDATE products
                SET min_stock = ?, brand = ?, description = ?, price = ?, currency = ?,
                    updated_at = datetime('now', 'localtime')
                WHERE code = ?
              `).run(minQty, brand, description, price, currency, finalCode)
            }
            results.updated++
          } else {
            // Create new product
            db.prepare(`
              INSERT INTO products (code, name, category, brand, description, unit, stock_quantity, min_stock, price, currency)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            `).run(finalCode, name || finalCode, category, brand, description, unit, qty, minQty, price, currency)

            if (qty > 0) {
              db.prepare(`
                INSERT INTO stock_movements (product_code, type, quantity, reason)
                VALUES (?, 'entrada', ?, 'Importación Excel')
              `).run(finalCode, qty)
            }
            results.created++
          }
        } catch (rowErr) {
          results.errors.push({ fila: name || finalCode, error: rowErr.message })
        }
      }
    })

    importTx()
    res.json(results)
  } catch (err) {
    res.status(500).json({ error: `Error procesando el archivo: ${err.message}` })
  }
})

module.exports = router
