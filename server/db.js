const Database = require('better-sqlite3')
const path = require('path')
const { app } = require('electron')

// Store DB in AppData (persists across app updates/reinstalls)
const userDataPath = app.getPath('userData')
const dbPath = path.join(userDataPath, 'stock.db')

console.log('[DB] Database path:', dbPath)

const db = new Database(dbPath)

// Performance pragmas
db.pragma('journal_mode = WAL')
db.pragma('foreign_keys = ON')
db.pragma('synchronous = NORMAL')

// ─── Schema ───────────────────────────────────────────────────────────────────

db.exec(`
  CREATE TABLE IF NOT EXISTS categories (
    name        TEXT PRIMARY KEY,
    description TEXT,
    created_at  TEXT DEFAULT (datetime('now', 'localtime'))
  );

  CREATE TABLE IF NOT EXISTS products (
    code           TEXT PRIMARY KEY,
    name           TEXT NOT NULL,
    category       TEXT NOT NULL REFERENCES categories(name) ON UPDATE CASCADE ON DELETE RESTRICT,
    description    TEXT,
    brand          TEXT,
    unit           TEXT NOT NULL DEFAULT 'unidad',
    stock_quantity REAL NOT NULL DEFAULT 0 CHECK(stock_quantity >= 0),
    min_stock      REAL NOT NULL DEFAULT 0 CHECK(min_stock >= 0),
    price          REAL NOT NULL DEFAULT 0,
    currency       TEXT NOT NULL DEFAULT 'ARS',
    created_at     TEXT DEFAULT (datetime('now', 'localtime')),
    updated_at     TEXT DEFAULT (datetime('now', 'localtime'))
  );

  CREATE TABLE IF NOT EXISTS stock_movements (
    id           INTEGER PRIMARY KEY AUTOINCREMENT,
    product_code TEXT NOT NULL REFERENCES products(code) ON DELETE CASCADE,
    type         TEXT NOT NULL CHECK(type IN ('entrada', 'salida')),
    quantity     REAL NOT NULL CHECK(quantity > 0),
    reason       TEXT,
    notes        TEXT,
    created_at   TEXT DEFAULT (datetime('now', 'localtime'))
  );
`)

// ─── Migrations for existing DB ───────────────────────────────────────────────
try {
  db.exec('ALTER TABLE products ADD COLUMN price REAL NOT NULL DEFAULT 0;')
} catch (e) {
  // Ignore error if column already exists
}

try {
  db.exec('ALTER TABLE products ADD COLUMN currency TEXT NOT NULL DEFAULT "ARS";')
} catch (e) {
  // Ignore error if column already exists
}


// ─── Default categories for PC components ─────────────────────────────────────

const insertCat = db.prepare('INSERT OR IGNORE INTO categories (name) VALUES (?)')
const seedTx = db.transaction(() => {
  const defaults = [
    'CPU / Procesadores',
    'Memorias RAM',
    'Almacenamiento SSD/HDD',
    'Tarjetas de Video',
    'Placas Madre',
    'Fuentes de Poder',
    'Gabinetes',
    'Refrigeración',
    'Periféricos',
    'Cables y Adaptadores',
    'Monitores',
    'Redes y Conectividad',
    'Laptops',
    'Otros',
  ]
  defaults.forEach(name => insertCat.run(name))
})
seedTx()

module.exports = db
