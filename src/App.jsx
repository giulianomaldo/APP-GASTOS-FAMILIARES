import { useEffect, useState } from 'react'
import { HashRouter, Routes, Route, NavLink, useNavigate } from 'react-router-dom'
import DashboardGastos from './pages/DashboardGastos.jsx'
import Gastos from './pages/Gastos.jsx'
import ExportarExcel from './pages/ExportarExcel.jsx'
import DetallePersona from './pages/DetallePersona.jsx'
import Configuracion from './pages/Configuracion.jsx'
import { getConfiguracion } from './api'

const NAV = [
  { to: '/',        icon: 'summary', label: 'Resumen y Deudas' },
  { to: '/gastos',  icon: 'expenses', label: 'Gastos' },
  { to: '/detalle', icon: 'people', label: 'Por Persona' },
  { to: '/excel',   icon: 'spreadsheet', label: 'Exportar Excel' },
  { to: '/ajustes', icon: 'settings', label: 'Configuración' },
]

const NAV_ICON_PATHS = {
  summary: 'M3 3h8v8H3z M13 3h8v5h-8z M13 10h8v11h-8z M3 13h8v8H3z',
  expenses: 'M4 5h16M4 10h16M4 15h10M4 20h8 M17 15l4 4m0-4-4 4',
  people: 'M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2 M10 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8 M20 21v-2a4 4 0 0 0-3-3.87 M16 3.13a4 4 0 0 1 0 7.75',
  spreadsheet: 'M4 3h12l4 4v14H4z M16 3v5h5 M8 12h8M8 16h8M8 20h8 M12 11v10',
  settings: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z M19.4 15a1.7 1.7 0 0 0 .34 1.88l.06.06-1.7 2.94-.08-.02a1.7 1.7 0 0 0-1.77.52l-.05.07h-3.4l-.05-.07a1.7 1.7 0 0 0-1.77-.52l-.08.02-1.7-2.94.06-.06A1.7 1.7 0 0 0 9.6 15l-.09-.04v-3.4l.09-.04a1.7 1.7 0 0 0-.34-1.88L9.2 9.58l1.7-2.94.08.02a1.7 1.7 0 0 0 1.77-.52l.05-.07h3.4l.05.07a1.7 1.7 0 0 0 1.77.52l.08-.02 1.7 2.94-.06.06a1.7 1.7 0 0 0-.34 1.88l.09.04v3.4z',
}

function NavigationIcon({ name }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path d={NAV_ICON_PATHS[name]} />
    </svg>
  )
}

function AppShell({ newExpenseRequest, onNewExpense, onExpenseRequestHandled, onBackup, backing, toast }) {
  const navigate = useNavigate()
  const openNewExpense = () => {
    onNewExpense()
    navigate('/gastos')
  }

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="sidebar-header">
          <div className="brand-mark">GH</div>
          <div className="sidebar-title">Gastos del Hogar</div>
          <div className="sidebar-caption">Cuentas claras para todos</div>
        </div>

        <button className="btn new-expense-global" type="button" onClick={openNewExpense}>
          <span aria-hidden="true">＋</span> Nuevo gasto
        </button>

        <nav className="sidebar-nav" aria-label="Navegación principal">
          {NAV.map(({ to, icon, label }) => (
            <NavLink
              key={to}
              to={to}
              end={to === '/'}
              className={({ isActive }) => `nav-item${isActive ? ' active' : ''}`}
            >
              <span className="nav-icon"><NavigationIcon name={icon} /></span>
              {label}
            </NavLink>
          ))}
        </nav>

        <div className="sidebar-footer">
          <button className="btn backup-button" onClick={onBackup} disabled={backing}>
            {backing ? 'Guardando…' : 'Copia de seguridad'}
          </button>
        </div>
      </aside>

      <main className="main-content">
        <header className="app-topbar">
          <div>
            <span className="mobile-brand">Gastos del Hogar</span>
            <span className="topbar-eyebrow">HOGAR</span>
            <p>Un lugar para llevar las cuentas con claridad.</p>
          </div>
          <button className="btn new-expense-top" type="button" onClick={openNewExpense}>
            <span aria-hidden="true">＋</span> Nuevo gasto
          </button>
        </header>
        <Routes>
          <Route path="/" element={<DashboardGastos />} />
          <Route path="/gastos" element={<Gastos openRequest={newExpenseRequest} onRequestHandled={onExpenseRequestHandled} />} />
          <Route path="/detalle" element={<DetallePersona />} />
          <Route path="/excel" element={<ExportarExcel />} />
          <Route path="/ajustes" element={<Configuracion />} />
        </Routes>
      </main>

      <nav className="mobile-bottom-nav" aria-label="Navegación móvil">
        {NAV.map(({ to, icon, label }) => (
          <NavLink
            key={to}
            to={to}
            end={to === '/'}
            className={({ isActive }) => `mobile-nav-item${isActive ? ' active' : ''}`}
          >
            <span className="mobile-nav-icon"><NavigationIcon name={icon} /></span>
            <small>{label === 'Resumen y Deudas' ? 'Resumen' : label === 'Por Persona' ? 'Personas' : label === 'Exportar Excel' ? 'Excel' : label}</small>
          </NavLink>
        ))}
      </nav>

      {toast && (
        <div className={`app-toast ${toast.type === 'ok' ? 'success' : 'error'}`}>
          {toast.msg}
        </div>
      )}
    </div>
  )
}

export default function App() {
  const [configuracion, setConfiguracion] = useState(null)
  const [loadingConfiguration, setLoadingConfiguration] = useState(true)
  const [configurationError, setConfigurationError] = useState('')
  const [toast, setToast] = useState(null)
  const [backing, setBacking] = useState(false)
  const [newExpenseRequest, setNewExpenseRequest] = useState(0)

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
      return setToast({ type: 'err', msg: 'La copia de seguridad está disponible en la app de escritorio.' })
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
    return <div className="app-state">Cargando la casa…</div>
  }

  if (configurationError) {
    return (
      <div className="app-state">
        <div className="card app-state-card">
          <h1 className="page-title">No pudimos abrir la configuración</h1>
          <p className="page-description">{configurationError}</p>
          <button className="btn" onClick={loadConfiguration}>Volver a intentar</button>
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
      <AppShell
        newExpenseRequest={newExpenseRequest}
        onNewExpense={() => setNewExpenseRequest(request => request + 1)}
        onExpenseRequestHandled={() => setNewExpenseRequest(0)}
        onBackup={handleBackup}
        backing={backing}
        toast={toast}
      />
    </HashRouter>
  )
}
