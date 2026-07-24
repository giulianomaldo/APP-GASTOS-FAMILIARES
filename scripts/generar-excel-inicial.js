/**
 * Genera el Excel inicial con los productos del cliente,
 * en el formato de importación de la app (con SKU generados).
 * Ejecutar: node scripts/generar-excel-inicial.js
 */

const XLSX = require('xlsx')
const path = require('path')
const os   = require('os')

const productos = [
  // [Código,               Nombre / Modelo,                   Categoría,         Marca,      Stock, MinStock, Unidad, Descripción, Precio, Moneda]
  ['PROC-AMD-RYZEN5',      'Procesador RYZEN 5',               'Procesadores',    'AMD',          1,       1, 'unidad', '', 150.00, 'USD'],
  ['MB-GIG-A520MKV2',     'Motherboard A520 M K V 2',         'Motherboards',    'GIGABYTE',     1,       1, 'unidad', '', 70.00, 'USD'],
  ['RAM-FUT-8GB',          'Memoria RAM 8 GB',                 'Memorias RAM',    'FUTURE',       3,       1, 'unidad', '', 20.00, 'USD'],
  ['SSD-HIK-512GB',        'SSD M.2 512 GB',                  'Almacenamiento',  'HIKSEMI',      1,       1, 'unidad', '', 35.00, 'USD'],
  ['GAB-RAP-SENTINEL4F',   'Gabinete SENTINEL +4 FANES',      'Gabinetes',       'RAPTOR',       3,       1, 'unidad', '', 65.00, 'USD'],
  ['FTE-RAP-650W80B',      'Fuente 650W 80+ BRONCE',          'Fuentes de Poder','RAPTOR',       1,       1, 'unidad', '', 55.00, 'USD'],
  ['FTE-GIG-550W80S',      'Fuente 550W 80+ SILVER',          'Fuentes de Poder','GIGABYTE',     1,       1, 'unidad', '', 80.00, 'USD'],
  ['GPU-MSI-GTX16504G',    'Tarjeta de Video GTX 1650 4 GB',  'Tarjetas de Video','MSI',         1,       1, 'unidad', '', 160.00, 'USD'],
  ['GPU-GIG-GTX10606G',    'Tarjeta de Video GTX 1060 6 GB',  'Tarjetas de Video','GIGABYTE',    1,       1, 'unidad', '', 140.00, 'USD'],
  ['MON-RAP-HAWKEYE24',    'Monitor HAWK EYE 24"',            'Monitores',       'RAPTOR',       4,       1, 'unidad', '', 110.00, 'USD'],
  ['TEC-TDA-BORALITE',     'Teclado Mecánico BORA LITE',      'Teclados',        'T DAGGER',     3,       1, 'unidad', '', 35000.00, 'ARS'],
  ['MOU-FAN-KANATASB',     'Mouse KANATA S BLANCO',           'Mouse',           'FANTECH',      2,       1, 'unidad', '', 25000.00, 'ARS'],
  ['MOU-FAN-KANATASN',     'Mouse KANATA S NEGRO',            'Mouse',           'FANTECH',      3,       1, 'unidad', '', 25000.00, 'ARS'],
  ['MOU-FAN-KANATN',       'Mouse KANATA NEGRO',              'Mouse',           'FANTECH',      2,       1, 'unidad', '', 20000.00, 'ARS'],
  ['MP-RAP-260X210B',      'Mouse Pad 260x210 LOGO BLANCO',   'Mouse Pads',      'RAPTOR',       1,       1, 'unidad', '', 8000.00, 'ARS'],
  ['MP-RAP-260X210C',      'Mouse Pad 260x210 LOGO COLOR',    'Mouse Pads',      'RAPTOR',       3,       1, 'unidad', '', 8500.00, 'ARS'],
  ['MP-RAP-450X400B',      'Mouse Pad 450x400 LOGO BLANCO',   'Mouse Pads',      'RAPTOR',       3,       1, 'unidad', '', 12000.00, 'ARS'],
  ['MP-GEN-700X300NR',     'Mouse Pad 700x300 NEGRO/ROJO',    'Mouse Pads',      'GENIUS',       1,       1, 'unidad', '', 15000.00, 'ARS'],
  ['MP-AUL-900X400NC',     'Mouse Pad 900x400 NEGRO/CELESTE', 'Mouse Pads',      'AULA',         1,       1, 'unidad', '', 20000.00, 'ARS'],
  ['CMB-AUL-4EN1',         'Combo 4 EN 1',                    'Combos',          'AULA',         2,       1, 'unidad', '', 45000.00, 'ARS'],
  ['GPU-ASU-RTX3050',      'Tarjeta de Video RTX 3050',       'Tarjetas de Video','ASUS',        1,       1, 'unidad', '', 250.00, 'USD'],
]

// ── Hoja de importación (formato que entiende la app) ──────────────────────
const filasImport = productos.map(([Código, Nombre, Categoría, Marca, stockActual, stockMin, Unidad, Descripción, Precio, Moneda]) => ({
  'Código':       Código,
  'Nombre':       Nombre,
  'Categoría':    Categoría,
  'Marca':        Marca,
  'Unidad':       Unidad,
  'Stock Actual': stockActual,
  'Stock Mínimo': stockMin,
  'Descripción':  Descripción,
  'Precio':       Precio,
  'Moneda':       Moneda,
}))

const wb  = XLSX.utils.book_new()
const ws  = XLSX.utils.json_to_sheet(filasImport)

ws['!cols'] = [
  { wch: 22 }, // Código
  { wch: 35 }, // Nombre
  { wch: 20 }, // Categoría
  { wch: 14 }, // Marca
  { wch: 10 }, // Unidad
  { wch: 13 }, // Stock Actual
  { wch: 13 }, // Stock Mínimo
  { wch: 30 }, // Descripción
  { wch: 12 }, // Precio
  { wch: 10 }, // Moneda
]

XLSX.utils.book_append_sheet(wb, ws, 'Importar a la App')

// ── Hoja de referencia (formato visual similar al Excel original del cliente) ─
const filasVista = productos.map(([Código, Nombre, Categoría, Marca, stockActual, , Unidad, , Precio, Moneda]) => ({
  'Categoría':    Categoría,
  'Marca':        Marca,
  'Nombre / Modelo': Nombre,
  'Stock':        stockActual,
  'Unidad':       Unidad,
  'Precio':       Precio,
  'Moneda':       Moneda,
  'Código (SKU)': Código,
}))

const ws2 = XLSX.utils.json_to_sheet(filasVista)
ws2['!cols'] = [
  { wch: 20 },
  { wch: 14 },
  { wch: 35 },
  { wch: 8  },
  { wch: 8  },
  { wch: 12 },
  { wch: 10 },
  { wch: 22 },
]
XLSX.utils.book_append_sheet(wb, ws2, 'Vista General')

// ── Guardar en el Desktop ──────────────────────────────────────────────────
const dest = path.join(os.homedir(), 'Desktop', 'stock_inicial_cliente.xlsx')
XLSX.writeFile(wb, dest)
console.log('✅ Excel generado en:', dest)
