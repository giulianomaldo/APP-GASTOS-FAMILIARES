import { useState } from 'react'
import { exportExcel, importExcel } from '../api.js'

export default function ImportExport() {
  const [importing, setImporting] = useState(false)
  const [exporting, setExporting] = useState(false)
  const [importResult, setImportResult] = useState(null)
  const [error, setError]   = useState('')
  const [dragOver, setDragOver] = useState(false)

  const handleExport = async () => {
    setError('')
    setExporting(true)
    try {
      await exportExcel()
    } catch (e) {
      setError(`Error al exportar: ${e.message}`)
    } finally {
      setExporting(false)
    }
  }

  const handleFile = async (file) => {
    if (!file) return
    if (!file.name.match(/\.(xlsx|xls)$/i)) {
      return setError('Solo se admiten archivos .xlsx o .xls')
    }
    setError('')
    setImportResult(null)
    setImporting(true)
    try {
      const result = await importExcel(file)
      setImportResult(result)
    } catch (e) {
      setError(`Error al importar: ${e.message}`)
    } finally {
      setImporting(false)
    }
  }

  const handleFileInput = (e) => {
    const file = e.target.files[0]
    e.target.value = ''
    handleFile(file)
  }

  const handleDrop = (e) => {
    e.preventDefault()
    setDragOver(false)
    handleFile(e.dataTransfer.files[0])
  }

  return (
    <>
      <div className="page-header">
        <span className="page-title">📊 Importar / Exportar Excel</span>
      </div>

      <div className="page-body">
        {error && <div className="alert alert-danger">{error}</div>}

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>

          {/* ─── Export ─────────────────────────────────── */}
          <div className="groupbox" style={{ paddingTop: 8, position: 'relative' }}>
            <span className="groupbox-legend">Exportar a Excel</span>
            <div className="groupbox-body">
              <p style={{ fontSize: 12, marginBottom: 10, color: '#333' }}>
                Genera un archivo <strong>.xlsx</strong> con dos hojas:
              </p>
              <ul style={{ fontSize: 12, paddingLeft: 18, marginBottom: 14, color: '#444', lineHeight: 1.8 }}>
                <li><strong>Hoja 1 — Stock Actual:</strong> Todos los productos con código, nombre, marca, categoría, stock actual y mínimo</li>
                <li><strong>Hoja 2 — Historial Movimientos:</strong> Todas las entradas y salidas registradas con fecha y motivo</li>
              </ul>

              <button
                className="btn btn-success w-100"
                onClick={handleExport}
                disabled={exporting}
                style={{ justifyContent: 'center', padding: '8px 14px' }}
              >
                {exporting ? '⏳ Generando archivo…' : '📥 Exportar Stock (.xlsx)'}
              </button>
            </div>
          </div>

          {/* ─── Import ─────────────────────────────────── */}
          <div className="groupbox" style={{ paddingTop: 8, position: 'relative' }}>
            <span className="groupbox-legend">Importar desde Excel</span>
            <div className="groupbox-body">
              <p style={{ fontSize: 12, marginBottom: 8, color: '#333' }}>
                Actualiza el stock desde un archivo <strong>.xlsx</strong>.
                La primera hoja debe tener columnas con estos encabezados:
              </p>

              <div style={{ background: '#F5F3EE', border: '1px solid #ACA899', padding: '6px 10px', marginBottom: 10, fontSize: 11 }}>
                <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                  <thead>
                    <tr>
                      {['Código *', 'Nombre *', 'Categoría', 'Marca', 'Unidad', 'Stock Actual', 'Stock Mínimo', 'Descripción'].map(h => (
                        <th key={h} style={{ padding: '2px 4px', textAlign: 'left', fontSize: 10, fontWeight: 700, borderBottom: '1px solid #ACA899' }}>{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      {['RAM-8GB', 'Memoria RAM 8GB', 'Memorias RAM', 'Kingston', 'unidad', '10', '2', 'DDR4 3200MHz'].map((v,i) => (
                        <td key={i} style={{ padding: '2px 4px', fontSize: 10, color: '#666' }}>{v}</td>
                      ))}
                    </tr>
                  </tbody>
                </table>
              </div>

              {/* Drop Zone */}
              <div
                onDragOver={e => { e.preventDefault(); setDragOver(true) }}
                onDragLeave={() => setDragOver(false)}
                onDrop={handleDrop}
                style={{
                  border: `2px dashed ${dragOver ? '#316AC5' : '#ACA899'}`,
                  background: dragOver ? '#EEF3FF' : '#FAFAF8',
                  padding: '20px',
                  textAlign: 'center',
                  cursor: 'pointer',
                  marginBottom: 8,
                  fontSize: 12,
                  color: dragOver ? '#003399' : '#716F64',
                  transition: 'all 0.15s',
                }}
                onClick={() => document.getElementById('excel-input').click()}
              >
                {importing
                  ? '⏳ Procesando archivo…'
                  : '📂 Arrastre un archivo .xlsx aquí o haga clic para seleccionar'
                }
              </div>

              <input
                id="excel-input"
                type="file"
                accept=".xlsx,.xls"
                style={{ display: 'none' }}
                onChange={handleFileInput}
              />

              <button
                className="btn btn-primary w-100"
                onClick={() => document.getElementById('excel-input').click()}
                disabled={importing}
                style={{ justifyContent: 'center' }}
              >
                {importing ? '⏳ Importando…' : '📤 Seleccionar archivo Excel'}
              </button>
            </div>
          </div>
        </div>

        {/* ─── Import Result ──────────────────────────────── */}
        {importResult && (
          <div style={{ marginTop: 12 }}>
            <div className={`alert ${importResult.errors?.length > 0 ? 'alert-warning' : 'alert-success'}`}>
              <div>
                ✅ Importación completada:&nbsp;
                <strong>{importResult.created}</strong> producto(s) nuevo(s)&nbsp;|&nbsp;
                <strong>{importResult.updated}</strong> actualizado(s)&nbsp;|&nbsp;
                <strong>{importResult.skipped || 0}</strong> omitido(s)
              </div>
            </div>

            {importResult.errors?.length > 0 && (
              <div className="groupbox" style={{ paddingTop: 8, position: 'relative', marginTop: 8 }}>
                <span className="groupbox-legend">Errores ({importResult.errors.length})</span>
                <div className="groupbox-body">
                  <div className="table-wrapper">
                    <table>
                      <thead><tr><th>Fila / Producto</th><th>Error</th></tr></thead>
                      <tbody>
                        {importResult.errors.map((e, i) => (
                          <tr key={i}>
                            <td>{e.fila}</td>
                            <td style={{ color: '#842029' }}>{e.error}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Info Notes */}
        <div style={{ marginTop: 14 }}>
          <div className="alert alert-info">
            ℹ️ <strong>Cómo funciona la importación:</strong> Si el <em>Código</em> ya existe en la base de datos,
            se actualiza el stock (y se registra el movimiento correspondiente). Si es nuevo, se crea el producto.
            Las categorías nuevas se crean automáticamente.
          </div>
        </div>
      </div>
    </>
  )
}
