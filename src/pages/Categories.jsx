import { useEffect, useState } from 'react'
import { getCategories, createCategory, deleteCategory } from '../api.js'

export default function Categories() {
  const [categories, setCategories] = useState([])
  const [loading, setLoading]       = useState(true)
  const [error, setError]           = useState('')
  const [success, setSuccess]       = useState('')

  // Add form
  const [newName, setNewName] = useState('')
  const [newDesc, setNewDesc] = useState('')
  const [saving, setSaving]   = useState(false)

  const load = () => {
    setLoading(true)
    getCategories()
      .then(setCategories)
      .catch(e => setError(e.message))
      .finally(() => setLoading(false))
  }

  useEffect(() => { load() }, [])

  const handleAdd = async (e) => {
    e.preventDefault()
    setError(''); setSuccess('')
    if (!newName.trim()) return setError('Ingrese un nombre para la categoría')
    setSaving(true)
    try {
      await createCategory({ name: newName.trim(), description: newDesc.trim() || null })
      setSuccess(`Categoría "${newName.trim()}" creada correctamente`)
      setNewName(''); setNewDesc('')
      load()
    } catch (e) {
      setError(e.message)
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async (name) => {
    setError(''); setSuccess('')
    if (!window.confirm(`¿Eliminar la categoría "${name}"?\nSolo se puede eliminar si no tiene productos asociados.`)) return
    try {
      await deleteCategory(name)
      setSuccess(`Categoría "${name}" eliminada`)
      load()
    } catch (e) {
      setError(e.message)
    }
  }

  return (
    <>
      <div className="page-header">
        <span className="page-title">📂 Gestión de Categorías</span>
        <button className="btn btn-sm" onClick={load}>🔄 Actualizar</button>
      </div>

      <div className="page-body">
        {error   && <div className="alert alert-danger">{error}</div>}
        {success && <div className="alert alert-success">{success}</div>}

        <div style={{ display: 'grid', gridTemplateColumns: '280px 1fr', gap: 12 }}>

          {/* Add Form */}
          <div className="groupbox" style={{ paddingTop: 8, position: 'relative', alignSelf: 'start' }}>
            <span className="groupbox-legend">Nueva Categoría</span>
            <div className="groupbox-body">
              <form onSubmit={handleAdd}>
                <div className="form-group" style={{ marginBottom: 8 }}>
                  <label>Nombre *</label>
                  <input
                    type="text"
                    value={newName}
                    onChange={e => setNewName(e.target.value)}
                    placeholder="ej: Tarjetas de Red"
                  />
                </div>
                <div className="form-group" style={{ marginBottom: 10 }}>
                  <label>Descripción (opcional)</label>
                  <textarea
                    value={newDesc}
                    onChange={e => setNewDesc(e.target.value)}
                    rows={2}
                    placeholder="Descripción de la categoría…"
                  />
                </div>
                <button type="submit" className="btn btn-primary w-100" disabled={saving} style={{ justifyContent: 'center' }}>
                  {saving ? 'Guardando…' : '+ Agregar Categoría'}
                </button>
              </form>
            </div>
          </div>

          {/* Category List */}
          <div className="groupbox" style={{ paddingTop: 8, position: 'relative' }}>
            <span className="groupbox-legend">Categorías Registradas ({categories.length})</span>
            <div className="groupbox-body" style={{ padding: '10px 8px 8px' }}>
              {loading ? (
                <div className="loading">Cargando…</div>
              ) : (
                <div className="table-wrapper">
                  <table>
                    <thead>
                      <tr>
                        <th>Nombre</th>
                        <th>Descripción</th>
                        <th>Creado</th>
                        <th className="text-center">Acciones</th>
                      </tr>
                    </thead>
                    <tbody>
                      {categories.map(c => (
                        <tr key={c.name}>
                          <td className="fw-bold">{c.name}</td>
                          <td className="text-muted">{c.description || '—'}</td>
                          <td className="text-muted">{c.created_at?.slice(0,10)}</td>
                          <td className="text-center">
                            <button
                              className="btn btn-sm btn-danger btn-icon"
                              title="Eliminar (solo si no tiene productos)"
                              onClick={() => handleDelete(c.name)}
                            >
                              🗑️
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        </div>

        <div className="alert alert-info" style={{ marginTop: 12 }}>
          ℹ️ <strong>Nota:</strong> Las categorías que tienen productos asociados no se pueden eliminar.
          Primero reasigne o elimine los productos de esa categoría.
        </div>
      </div>
    </>
  )
}
