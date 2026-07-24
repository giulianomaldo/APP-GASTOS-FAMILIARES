import { useState } from 'react'
import { HashRouter, Routes, Route, NavLink } from 'react-router-dom'
import Dashboard from './pages/Dashboard.jsx'
import Products from './pages/Products.jsx'
import StockMovement from './pages/StockMovement.jsx'
import ImportExport from './pages/ImportExport.jsx'
import Categories from './pages/Categories.jsx'

const NAV = [
  { to: '/',           icon: '🖥️',  label: 'Dashboard'        },
  { to: '/products',   icon: '📦',  label: 'Stock / Productos' },
  { to: '/movement',   icon: '🔄',  label: 'Movimientos'       },
  { to: '/categories', icon: '📂',  label: 'Categorías'        },
  { to: '/excel',      icon: '📊',  label: 'Excel'             },
]

export default function App() {
  const [toast, setToast] = useState(null)   // { type: 'ok'|'err', msg: '' }
  const [backing, setBacking] = useState(false)

  const handleBackup = async () => {
    if (!window.electronAPI?.backupDB) {
      return setToast({ type: 'err', msg: 'Solo disponible dentro de la app.' })
    }
    setBacking(true)
    try {
      const result = await window.electronAPI.backupDB()
      if (result.success) {
        setToast({ type: 'ok', msg: `✅ Backup guardado correctamente.` })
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
            <div className="sidebar-title">📦 Control Stock</div>
            <div className="sidebar-subtitle">Componentes PC</div>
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
          <div style={{ padding: '8px 10px', borderTop: '1px solid rgba(255,255,255,0.15)' }}>
            <button
              className="btn w-100"
              onClick={handleBackup}
              disabled={backing}
              style={{
                justifyContent: 'center',
                background: 'rgba(255,255,255,0.12)',
                color: '#FFFFFF',
                border: '1px solid rgba(255,255,255,0.25)',
                fontSize: 11,
                boxShadow: 'none',
              }}
              title="Guardar copia de seguridad de la base de datos"
            >
              {backing ? '⏳ Guardando…' : '💾 Backup'}
            </button>
          </div>

          <div className="sidebar-footer">v1.0.0</div>
        </aside>

        {/* ─── Main ────────────────────────────────────── */}
        <main className="main-content">
          <Routes>
            <Route path="/"           element={<Dashboard />} />
            <Route path="/products"   element={<Products />} />
            <Route path="/movement"   element={<StockMovement />} />
            <Route path="/categories" element={<Categories />} />
            <Route path="/excel"      element={<ImportExport />} />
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
          background: toast.type === 'ok' ? '#1E8449' : '#C0392B',
          color: '#FFFFFF',
          padding: '8px 20px',
          fontSize: 12,
          fontFamily: 'Tahoma, sans-serif',
          border: `1px solid ${toast.type === 'ok' ? '#17643A' : '#922B21'}`,
          boxShadow: '2px 2px 6px rgba(0,0,0,0.4)',
          zIndex: 9999,
          whiteSpace: 'nowrap',
        }}>
          {toast.msg}
        </div>
      )}
    </HashRouter>
  )
}
