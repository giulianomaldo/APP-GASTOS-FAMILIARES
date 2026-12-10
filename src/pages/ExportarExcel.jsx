import { useEffect, useState } from 'react'
import { getConfiguracion, getExcelExportUrl } from '../api'

export default function ExportarExcel() {
  const exportUrl = getExcelExportUrl()
  const [currency, setCurrency] = useState('')
  const [error, setError] = useState('')
  const [downloadStarted, setDownloadStarted] = useState(false)

  useEffect(() => {
    getConfiguracion()
      .then(configuration => setCurrency(configuration.configuracion.moneda))
      .catch(loadError => setError(loadError.message))
  }, [])

  return (
    <div className="export-page">
      <div className="export-header">
        <h1 className="page-title">Exportar a Excel</h1>
        <p className="page-description">Guardá una copia clara de las cuentas del hogar.</p>
      </div>
      {error && <div className="setup-error" role="alert">{error}</div>}

      <section className="export-card card">
        <div className="export-icon" aria-hidden="true">XLS</div>
        <div className="export-content">
          <span className="export-eyebrow">Informe completo</span>
          <h2>Descargar la planilla</h2>
          <p>
            El archivo incluye el detalle de gastos, los integrantes, las cuentas pendientes y los pagos registrados.
          </p>
          <ul className="export-sheet-list">
            <li><span>1</span> Gastos y préstamos</li>
            <li><span>2</span> Saldos actuales</li>
            <li><span>3</span> Pagos registrados</li>
          </ul>
          {currency && <p className="export-currency">Moneda: <strong>{currency}</strong></p>}
          <a
            href={exportUrl}
            download
            className="btn export-download"
            onClick={() => {
              setDownloadStarted(true)
              window.setTimeout(() => setDownloadStarted(false), 4000)
            }}
          >
            ↓ Descargar archivo Excel
          </a>
          {downloadStarted && (
            <p className="export-success" role="status">La descarga comenzó. Revisá la carpeta de descargas.</p>
          )}
        </div>
      </section>
    </div>
  )
}
