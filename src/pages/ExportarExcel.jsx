import { useEffect, useState } from 'react'
import { getConfiguracion, getExcelExportUrl } from '../api'

export default function ExportarExcel() {
  const exportUrl = getExcelExportUrl()
  const [currency, setCurrency] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    getConfiguracion()
      .then(configuration => setCurrency(configuration.configuracion.moneda))
      .catch(loadError => setError(loadError.message))
  }, [])

  return (
    <div style={{ maxWidth: 800 }}>
      <h1 className="page-title">Exportar a Excel</h1>
      <p className="page-description">Descarga el historial de gastos y el resumen de saldos actuales.</p>
      {currency && <p className="page-description">Moneda configurada: <strong>{currency}</strong></p>}
      {error && <div className="setup-error" role="alert">{error}</div>}

      <div className="card" style={{ display: 'flex', gap: 24, alignItems: 'center' }}>
        <div style={{ fontSize: 48 }}>📥</div>
        <div style={{ flex: 1 }}>
          <h2 style={{ fontSize: 18, color: '#fff', marginBottom: 8 }}>Descargar Reporte Completo</h2>
          <p style={{ color: '#94a3b8', fontSize: 14, marginBottom: 16 }}>
            Se generará un archivo que puedes abrir tanto con <strong>Microsoft Excel</strong> como con <strong>Google Sheets</strong>. 
            Contiene dos hojas: el detalle de todos los gastos y el resumen total con los saldos de cada integrante.
          </p>
          <a href={exportUrl} download className="btn" style={{ textDecoration: 'none' }}>
            Descargar Planilla (Excel / Sheets)
          </a>
        </div>
      </div>
    </div>
  )
}
