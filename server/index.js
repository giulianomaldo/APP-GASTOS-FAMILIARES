const express = require('express')
const cors = require('cors')

const app = express()
const PORT = 3001

app.use(cors({ origin: '*' }))
app.use(express.json({ limit: '50mb' }))
app.use(express.urlencoded({ extended: true, limit: '50mb' }))

// Routes
app.use('/api/categories', require('./routes/categories'))
app.use('/api/products',   require('./routes/products'))
app.use('/api/movements',  require('./routes/movements'))
app.use('/api/excel',      require('./routes/excel'))

// Health check
app.get('/api/ping', (_req, res) => res.json({ ok: true }))

app.listen(PORT, '127.0.0.1', () => {
  console.log(`[Server] Running on http://127.0.0.1:${PORT}`)
})

module.exports = app
