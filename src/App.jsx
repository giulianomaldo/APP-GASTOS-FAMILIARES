import { useEffect, useState } from 'react'
import { HashRouter, Routes, Route, NavLink } from 'react-router-dom'
import DashboardGastos from './pages/DashboardGastos.jsx'
import Gastos from './pages/Gastos.jsx'
import ExportarExcel from './pages/ExportarExcel.jsx'
import DetallePersona from './pages/DetallePersona.jsx'
import Configuracion from './pages/Configuracion.jsx'
import { getConfiguracion } from './api'

const NAV = [
  { to: '/',        icon: '📊', label: 'Saldos y Resumen' },
  { to: '/gastos',  icon: '💳', label: 'Control de Gastos' },
  { to: '/detalle', icon: '👤', label: 'Detalle por Persona' },
  { to: '/excel',   icon: '📥', label: 'Exportar a Excel' },
  { to: '/ajustes', icon: '⚙️', label: 'Ajustes' },
]

export default function App() {
  const [configuracion, setConfiguracion] = useState(null)
  const [loadingConfiguration, setLoadingConfiguration] = useState(true)
  const [configurationError, setConfigurationError] = useState('')
  const [toast, setToast] = useState(null)
  const [backing, setBacking] = useState(false)

  const loadConfiguration = async () => {
    try {
      setLoadingConfiguration(true)
      setConfigurationError('')
      setConfiguracion(await getConfiguracion())
    } catch (error) {
      setConfigurationError(error.message)
    } finally {
      setLoadingConfiguration(false)
    }
  }

  useEffect(() => {
    loadConfiguration()
  }, [])

  const handleBackup = async () => {
    if (!window.electronAPI?.backupDB) {
      return setToast({ type: 'err', msg: 'Solo disponible dentro de la app.' })
    }
    setBacking(true)
    try {
      const result = await window.electronAPI.backupDB()
      if (result.success) {
        setToast({ type: 'ok', msg: 'Copia de seguridad guardada.' })
      } else if (result.message !== 'Cancelado') {
        setToast({ type: 'err', msg: result.message })
      }
    } catch (error) {
      setToast({ type: 'err', msg: error.message })
    } finally {
      setBacking(false)
      setTimeout(() => setToast(null), 4000)
    }
  }

  if (loadingConfiguration) {
    return <div className="app-state">Cargando configuración del hogar…</div>
  }

  if (configurationError) {
    return (
      <div className="app-state">
        <div className="card app-state-card">
          <h1 className="page-title">No se pudo cargar la configuración</h1>
          <p className="page-description">{configurationError}</p>
          <button className="btn" onClick={loadConfiguration}>Reintentar</button>
        </div>
      </div>
    )
  }

  if (!configuracion?.configuracion?.onboardingCompletado) {
    return (
      <Configuracion
        onboarding
        initialConfiguration={configuracion}
        onComplete={setConfiguracion}
      />
    )
  }

  return (
    <HashRouter>
      <div className="app-shell">
        <aside className="sidebar">
          <div className="sidebar-header">
            <div className="sidebar-title">Gastos del Hogar</div>
          </div>

          <nav className="sidebar-nav">
            {NAV.map(({ to, icon, label }) => (
              <NavLink
                key={to}
                to={to}
                end={to === '/'}
                className={({ isActive }) => `nav-item${isActive ? ' active' : ''}`}
              >
                <span className="nav-icon">{icon}</span>
                {label}
              </NavLink>
            ))}
          </nav>

          <div className="sidebar-footer">
            <button className="btn backup-button" onClick={handleBackup} disabled={backing}>
              {backing ? 'Guardando…' : 'Copia de Seguridad'}
            </button>
          </div>
        </aside>

        <main className="main-content">
          <Routes>
            <Route path="/" element={<DashboardGastos />} />
            <Route path="/gastos" element={<Gastos />} />
            <Route path="/detalle" element={<DetallePersona />} />
            <Route path="/excel" element={<ExportarExcel />} />
            <Route path="/ajustes" element={<Configuracion />} />
          </Routes>
        </main>
      </div>

      {toast && (
        <div className={`app-toast ${toast.type === 'ok' ? 'success' : 'error'}`}>
          {toast.msg}
        </div>
      )}
    </HashRouter>
  )
}
