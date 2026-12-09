import { useState } from 'react'
import { HashRouter, Routes, Route, NavLink } from 'react-router-dom'
import DashboardGastos from './pages/DashboardGastos.jsx'
import Gastos from './pages/Gastos.jsx'
import ExportarExcel from './pages/ExportarExcel.jsx'
import DetallePersona from './pages/DetallePersona.jsx'

const NAV = [
  { to: '/',        icon: '📊', label: 'Saldos y Resumen' },
  { to: '/gastos',  icon: '💳', label: 'Control de Gastos' },
  { to: '/detalle', icon: '👤', label: 'Detalle por Persona' },
  { to: '/excel',   icon: '📥', label: 'Exportar a Excel'  },
]

export default function App() {
  const [toast, setToast] = useState(null)
  const [backing, setBacking] = useState(false)

  const handleBackup = async () => {
    if (!window.electronAPI?.backupDB) {
      return setToast({ type: 'err', msg: 'Solo disponible dentro de la app.' })
    }
    setBacking(true)
    try {
      const result = await window.electronAPI.backupDB()
      if (result.success) {
        setToast({ type: 'ok', msg: `✅ Copia de seguridad guardada.` })
      } else if (result.message !== 'Cancelado') {
        setToast({ type: 'err', msg: `❌ ${result.message}` })
      }
    } catch (e) {
      setToast({ type: 'err', msg: `❌ ${e.message}` })
    } finally {
      setBacking(false)
      setTimeout(() => setToast(null), 4000)
    }
  }

  return (
    <HashRouter>
      <div className="app-shell">
        {/* ─── Sidebar ─────────────────────────────────── */}
        <aside className="sidebar">
          <div className="sidebar-header">
            <div className="sidebar-title">Gastos Familiares</div>
            <div className="sidebar-subtitle">Luana, Steve, Noe, Maximo</div>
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

          {/* ─── Backup Button ───────────────────────── */}
          <div style={{ padding: '8px 16px', borderTop: '1px solid rgba(255,255,255,0.1)' }}>
            <button
              className="btn"
              onClick={handleBackup}
              disabled={backing}
              style={{
                width: '100%',
                justifyContent: 'center',
                background: 'rgba(255,255,255,0.05)',
                border: '1px solid rgba(255,255,255,0.1)',
                fontSize: 13,
                color: '#94a3b8'
              }}
            >
              {backing ? '⏳ Guardando…' : '💾 Copia de Seguridad'}
            </button>
          </div>
        </aside>

        {/* ─── Main ────────────────────────────────────── */}
        <main className="main-content">
          <Routes>
            <Route path="/"        element={<DashboardGastos />} />
            <Route path="/gastos"  element={<Gastos />} />
            <Route path="/detalle" element={<DetallePersona />} />
            <Route path="/excel"   element={<ExportarExcel />} />
          </Routes>
        </main>
      </div>

      {/* ─── Toast Notification ──────────────────────── */}
      {toast && (
        <div style={{
          position: 'fixed',
          bottom: 20,
          left: '50%',
          transform: 'translateX(-50%)',
          background: toast.type === 'ok' ? '#10b981' : '#ef4444',
          color: '#ffffff',
          padding: '12px 24px',
          borderRadius: '8px',
          fontSize: 14,
          fontWeight: 600,
          boxShadow: '0 4px 12px rgba(0,0,0,0.3)',
          zIndex: 9999,
        }}>
          {toast.msg}
        </div>
      )}
    </HashRouter>
  )
}
