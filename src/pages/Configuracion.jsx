import { useEffect, useMemo, useState } from 'react'
import { getConfiguracion, getNetworkInfo, saveConfiguracion } from '../api'
import { isCurrencyCode } from '../utils/formatMoney'

const STEPS = [
  'Integrantes',
  'Absorciones',
  'Invitados',
  'Categorías',
]

const CURRENCIES = [
  { code: 'ARS', label: 'Pesos argentinos (ARS)' },
  { code: 'USD', label: 'Dólares estadounidenses (USD)' },
]

const CATEGORY_GROUPS = [
  {
    tipoBase: 'COMPRAS',
    titulo: 'Compras del hogar',
    suggestions: [
      'Comida / Supermercado',
      'Picada y snacks',
      'Productos de limpieza',
      'Artículos para la casa',
    ],
  },
  {
    tipoBase: 'PRESTAMO_INFORMAL',
    titulo: 'Gastos informales / Préstamos',
    suggestions: ['Préstamo personal / Gasto informal entre integrantes'],
  },
  {
    tipoBase: 'SERVICIOS',
    titulo: 'Servicios y gastos fijos',
    suggestions: ['Alquiler', 'Wi-Fi', 'Agua', 'Gas', 'Luz'],
  },
]

function makeId(prefix) {
  const suffix = globalThis.crypto?.randomUUID
    ? globalThis.crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(16).slice(2)}`
  return `${prefix}-${suffix}`
}

function suggestedCategories() {
  return CATEGORY_GROUPS.flatMap(group => group.suggestions.map((nombre, index) => ({
    id: `suggested-${group.tipoBase.toLowerCase()}-${index + 1}`,
    nombre,
    tipoBase: group.tipoBase,
    activa: true,
  })))
}

function createForm(configuration, onboarding) {
  const savedMembers = (configuration?.integrantes || []).map(member => ({
    ...member,
    esPermanente: true,
    activo: member.activo !== false,
  }))
  const integrantes = savedMembers.length > 0
    ? savedMembers
    : [{ id: makeId('member'), nombre: '', esPermanente: true, activo: true }]

  let categorias = configuration?.categorias || []
  if (onboarding) {
    const defaults = suggestedCategories()
    const existingKeys = new Set(categorias.map(category =>
      `${category.tipoBase}:${category.nombre.trim().toLocaleLowerCase()}`
    ))
    categorias = [
      ...defaults.filter(category =>
        !existingKeys.has(`${category.tipoBase}:${category.nombre.toLocaleLowerCase()}`)
      ),
      ...categorias,
    ]
  } else if (categorias.length === 0) {
    categorias = suggestedCategories()
  }

  const settings = configuration?.configuracion || {}
  return {
    integrantes,
    reglasAbsorcion: configuration?.reglasAbsorcion || [],
    reglasInvitado: configuration?.reglasInvitado || [],
    categorias,
    moneda: settings.moneda || '',
    reglaInvitadoPorDefecto: settings.reglaInvitadoPorDefecto || 'DIVIDIR_ENTRE_PRESENTES',
    responsableInvitadosPorDefectoId: settings.responsableInvitadosPorDefectoId || '',
  }
}

function validateAbsorptions(rules, members) {
  const memberById = new Map(members.map(member => [member.id, member]))
  const absorberByMember = new Map()
  for (const rule of rules) {
    if (!rule.absorbidoId || !rule.absorbeId) {
      return 'Completa quién es absorbido y quién absorbe cada regla.'
    }
    if (rule.absorbidoId === rule.absorbeId) {
      return 'Un integrante no puede absorber sus propios gastos.'
    }
    if (!memberById.has(rule.absorbidoId) || !memberById.has(rule.absorbeId)) {
      return 'Una regla de absorción apunta a un integrante inexistente.'
    }
    if (memberById.get(rule.absorbidoId).activo === false || memberById.get(rule.absorbeId).activo === false) {
      return 'Actualiza o elimina las reglas que incluyan integrantes dados de baja.'
    }
    if (absorberByMember.has(rule.absorbidoId)) {
      return 'Cada integrante puede tener un único responsable permanente.'
    }
    absorberByMember.set(rule.absorbidoId, rule.absorbeId)
  }

  for (const memberId of absorberByMember.keys()) {
    const visited = new Set()
    let current = memberId
    while (absorberByMember.has(current)) {
      if (visited.has(current)) return 'Las reglas forman un ciclo de absorción. Cambia las relaciones para continuar.'
      visited.add(current)
      current = absorberByMember.get(current)
    }
    if (visited.has(current)) return 'Las reglas forman un ciclo de absorción. Cambia las relaciones para continuar.'
  }
  return ''
}

function validateMembers(members) {
  const activeMembers = members.filter(member => member.activo !== false)
  if (activeMembers.length === 0) return 'Debe quedar al menos un integrante permanente activo.'
  const names = members.map(member => member.nombre.trim().toLocaleLowerCase())
  if (names.some(name => !name)) return 'Completa el nombre de cada integrante.'
  if (new Set(names).size !== names.length) return 'Los nombres de integrantes no pueden repetirse.'
  return ''
}

function validateGuestSettings(form) {
  const activeMembers = form.integrantes.filter(member => member.activo !== false)

  if (!['DIVIDIR_ENTRE_PRESENTES', 'ABSORBE_RESPONSABLE_FIJO'].includes(form.reglaInvitadoPorDefecto)) {
    return 'Selecciona qué regla aplicar cuando hay invitados.'
  }
  if (form.reglaInvitadoPorDefecto === 'ABSORBE_RESPONSABLE_FIJO') {
    const responsible = activeMembers.find(member => member.id === form.responsableInvitadosPorDefectoId)
    if (!responsible) return 'Selecciona un integrante activo que absorba los gastos de invitados.'
  }
  for (const rule of form.reglasInvitado) {
    if (!rule.etiqueta?.trim()) return 'Cada regla reutilizable de invitados necesita una etiqueta.'
    if (!rule.absorbePorIds?.length) return `Indica quién absorbe los gastos de "${rule.etiqueta}".`
    if (rule.absorbePorIds.some(id => !activeMembers.some(member => member.id === id))) {
      return `La regla de "${rule.etiqueta}" debe asignarse a integrantes activos.`
    }
  }
  return ''
}

function validateCategories(form) {
  const activeCategories = form.categorias.filter(category => category.activa !== false)
  if (activeCategories.length === 0) return 'Activa al menos una categoría de gastos.'
  if (activeCategories.some(category => !category.nombre.trim())) return 'Completa el nombre de cada categoría activa.'
  if (!isCurrencyCode(form.moneda)) return 'Selecciona una moneda válida.'
  return ''
}

function validateForm(form) {
  const memberError = validateMembers(form.integrantes)
  if (memberError) return memberError

  const absorptionError = validateAbsorptions(form.reglasAbsorcion, form.integrantes)
  if (absorptionError) return absorptionError

  const guestError = validateGuestSettings(form)
  if (guestError) return guestError

  return validateCategories(form)
}

export default function Configuracion({ onboarding = false, initialConfiguration, onComplete }) {
  const [form, setForm] = useState(() => createForm(initialConfiguration, onboarding))
  const [loading, setLoading] = useState(!initialConfiguration)
  const [loadError, setLoadError] = useState('')
  const [step, setStep] = useState(0)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [saving, setSaving] = useState(false)
  const [networkInfo, setNetworkInfo] = useState(null)
  const [networkError, setNetworkError] = useState('')
  const [copied, setCopied] = useState(false)
  const activeMembers = useMemo(
    () => form.integrantes.filter(member => member.activo !== false),
    [form.integrantes]
  )

  useEffect(() => {
    if (initialConfiguration) {
      setForm(createForm(initialConfiguration, onboarding))
      setLoading(false)
      return
    }

    let cancelled = false
    getConfiguracion()
      .then(configuration => {
        if (!cancelled) setForm(createForm(configuration, false))
      })
      .catch(loadError => {
        if (!cancelled) setLoadError(loadError.message)
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => { cancelled = true }
  }, [initialConfiguration, onboarding])

  useEffect(() => {
    if (onboarding || loading) return
    let cancelled = false
    getNetworkInfo()
      .then(info => {
        if (!cancelled) setNetworkInfo(info)
      })
      .catch(networkError => {
        if (!cancelled) setNetworkError(networkError.message)
      })
    return () => { cancelled = true }
  }, [onboarding, loading])

  const updateForm = (key, value) => {
    setForm(current => ({ ...current, [key]: value }))
    setError('')
    setNotice('')
  }

  const updateMember = (index, changes) => {
    updateForm('integrantes', form.integrantes.map((member, memberIndex) =>
      memberIndex === index ? { ...member, ...changes } : member
    ))
  }

  const setMemberCount = value => {
    const targetCount = Math.max(1, Number.parseInt(value, 10) || 1)
    const nextMembers = form.integrantes.slice(0, targetCount)
    while (nextMembers.length < targetCount) {
      nextMembers.push({ id: makeId('member'), nombre: '', esPermanente: true, activo: true })
    }
    updateForm('integrantes', nextMembers)
  }

  const addMember = () => updateForm('integrantes', [
    ...form.integrantes,
    { id: makeId('member'), nombre: '', esPermanente: true, activo: true },
  ])

  const removeMemberRow = index => {
    if (onboarding) {
      if (form.integrantes.length > 1) {
        updateForm('integrantes', form.integrantes.filter((_, memberIndex) => memberIndex !== index))
      }
      return
    }
    updateMember(index, { activo: form.integrantes[index].activo === false })
  }

  const updateListItem = (key, index, changes) => {
    updateForm(key, form[key].map((item, itemIndex) =>
      itemIndex === index ? { ...item, ...changes } : item
    ))
  }

  const addAbsorptionRule = () => updateForm('reglasAbsorcion', [
    ...form.reglasAbsorcion,
    { id: makeId('absorption'), absorbidoId: '', absorbeId: '' },
  ])

  const addGuestRule = () => updateForm('reglasInvitado', [
    ...form.reglasInvitado,
    { id: makeId('guest-rule'), etiqueta: '', absorbePorIds: [] },
  ])

  const addCategory = tipoBase => updateForm('categorias', [
    ...form.categorias,
    { id: makeId('category'), nombre: '', tipoBase, activa: true },
  ])

  const toggleGuestAbsorber = (index, memberId) => {
    const currentRule = form.reglasInvitado[index]
    const nextIds = currentRule.absorbePorIds.includes(memberId)
      ? currentRule.absorbePorIds.filter(id => id !== memberId)
      : [...currentRule.absorbePorIds, memberId]
    updateListItem('reglasInvitado', index, { absorbePorIds: nextIds })
  }

  const save = async () => {
    const validationError = validateForm(form)
    if (validationError) {
      setError(validationError)
      return false
    }

    setSaving(true)
    setError('')
    setNotice('')
    try {
      const payload = {
        configuracion: {
          onboardingCompletado: true,
          moneda: form.moneda.trim().toUpperCase(),
          reglaInvitadoPorDefecto: form.reglaInvitadoPorDefecto,
          responsableInvitadosPorDefectoId: form.reglaInvitadoPorDefecto === 'ABSORBE_RESPONSABLE_FIJO'
            ? form.responsableInvitadosPorDefectoId
            : null,
        },
        integrantes: form.integrantes.map(member => ({
          ...member,
          nombre: member.nombre.trim(),
          esPermanente: true,
        })),
        reglasAbsorcion: form.reglasAbsorcion,
        reglasInvitado: form.reglasInvitado.map(rule => ({ ...rule, etiqueta: rule.etiqueta.trim() })),
        categorias: form.categorias.map(category => ({ ...category, nombre: category.nombre.trim() })),
      }
      const result = await saveConfiguracion(payload)
      if (onboarding) {
        onComplete(result.configuration)
      } else {
        setForm(createForm(result.configuration, false))
        setNotice('La configuración se guardó correctamente.')
      }
      return true
    } catch (saveError) {
      setError(saveError.message)
      return false
    } finally {
      setSaving(false)
    }
  }

  const goNext = async () => {
    const message = step === 0
      ? validateMembers(form.integrantes)
      : step === 1
        ? validateAbsorptions(form.reglasAbsorcion, form.integrantes)
        : step === 2
          ? validateGuestSettings(form)
          : ''
    if (message) {
      setError(message)
      return
    }
    if (step === STEPS.length - 1) {
      await save()
    } else {
      setError('')
      setStep(current => current + 1)
    }
  }

  const copyNetworkAddress = async () => {
    if (!networkInfo?.url) return
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(networkInfo.url)
      } else {
        const field = document.createElement('textarea')
        field.value = networkInfo.url
        field.style.position = 'fixed'
        field.style.opacity = '0'
        document.body.appendChild(field)
        field.select()
        const success = document.execCommand('copy')
        document.body.removeChild(field)
        if (!success) throw new Error('El navegador no permitió copiar la dirección.')
      }
      setCopied(true)
      setTimeout(() => setCopied(false), 2500)
    } catch (copyError) {
      setNetworkError(copyError.message)
    }
  }

  const renderMembers = () => (
    <section className="setup-section">
      <div className="setup-section-heading">
        <div>
          <h2>Integrantes permanentes</h2>
          <p>Define quiénes viven en el hogar. Los integrantes dados de baja se conservan en el historial.</p>
        </div>
        {!onboarding && <button className="btn btn-secondary" type="button" onClick={addMember}>Agregar integrante</button>}
      </div>
      {onboarding && (
        <div className="form-group setup-count">
          <label htmlFor="member-count">¿Cuántas personas viven permanentemente en la casa?</label>
          <input
            id="member-count"
            className="input"
            type="number"
            min="1"
            value={form.integrantes.length}
            onChange={event => setMemberCount(event.target.value)}
          />
        </div>
      )}
      <div className="setup-list">
        {form.integrantes.map((member, index) => (
          <div className={`setup-member-row${member.activo === false ? ' is-inactive' : ''}`} key={member.id}>
            <label className="setup-row-label" htmlFor={`member-${member.id}`}>
              Integrante {index + 1}{member.activo === false ? ' · Inactivo' : ''}
            </label>
            <input
              id={`member-${member.id}`}
              className="input"
              value={member.nombre}
              disabled={member.activo === false}
              onChange={event => updateMember(index, { nombre: event.target.value })}
              placeholder="Nombre o apodo"
            />
            {onboarding ? (
              <button
                type="button"
                className="btn-icon"
                disabled={form.integrantes.length === 1}
                onClick={() => removeMemberRow(index)}
                aria-label={`Quitar integrante ${index + 1}`}
                title="Quitar fila"
              >
                Quitar
              </button>
            ) : (
              <button
                type="button"
                className={member.activo === false ? 'btn btn-secondary' : 'btn btn-danger'}
                onClick={() => removeMemberRow(index)}
              >
                {member.activo === false ? 'Reactivar' : 'Dar de baja'}
              </button>
            )}
          </div>
        ))}
      </div>
    </section>
  )

  const renderAbsorptions = () => (
    <section className="setup-section">
      <div className="setup-section-heading">
        <div>
          <h2>Absorción de gastos permanentes</h2>
          <p>Indica si una persona se hace cargo de la parte de otra. Un integrante puede absorber a varios.</p>
        </div>
        <button className="btn btn-secondary" type="button" onClick={addAbsorptionRule}>Agregar regla</button>
      </div>
      {form.reglasAbsorcion.length === 0 ? (
        <div className="setup-empty">No hay reglas permanentes. Si nadie absorbe a otra persona, continúa sin agregar reglas.</div>
      ) : (
        <div className="setup-list">
          {form.reglasAbsorcion.map((rule, index) => (
            <div className="setup-rule-row" key={rule.id}>
              <div className="form-group">
                <label htmlFor={`absorbed-${rule.id}`}>Quién es absorbido</label>
                <select
                  id={`absorbed-${rule.id}`}
                  className="select"
                  value={rule.absorbidoId}
                  onChange={event => updateListItem('reglasAbsorcion', index, { absorbidoId: event.target.value })}
                >
                  <option value="">Seleccionar integrante</option>
                  {form.integrantes.map(member => (
                    <option key={member.id} value={member.id}>{member.nombre || 'Sin nombre'}{member.activo === false ? ' (inactivo)' : ''}</option>
                  ))}
                </select>
              </div>
              <div className="form-group">
                <label htmlFor={`absorber-${rule.id}`}>Quién absorbe sus gastos</label>
                <select
                  id={`absorber-${rule.id}`}
                  className="select"
                  value={rule.absorbeId}
                  onChange={event => updateListItem('reglasAbsorcion', index, { absorbeId: event.target.value })}
                >
                  <option value="">Seleccionar responsable</option>
                  {activeMembers.map(member => (
                    <option key={member.id} value={member.id}>{member.nombre || 'Sin nombre'}</option>
                  ))}
                </select>
              </div>
              <button
                type="button"
                className="btn-icon"
                onClick={() => updateForm('reglasAbsorcion', form.reglasAbsorcion.filter((_, itemIndex) => itemIndex !== index))}
                aria-label={`Eliminar regla ${index + 1}`}
              >
                Quitar
              </button>
            </div>
          ))}
        </div>
      )}
    </section>
  )

  const renderGuests = () => (
    <section className="setup-section">
      <div className="setup-section-heading">
        <div>
          <h2>Reglas para invitados</h2>
          <p>Elige la regla general y agrega excepciones reutilizables para invitados frecuentes.</p>
        </div>
      </div>
      <div className="setup-policy-options">
        <label className="setup-radio-option">
          <input
            type="radio"
            name="guest-policy"
            checked={form.reglaInvitadoPorDefecto === 'DIVIDIR_ENTRE_PRESENTES'}
            onChange={() => {
              updateForm('reglaInvitadoPorDefecto', 'DIVIDIR_ENTRE_PRESENTES')
              updateForm('responsableInvitadosPorDefectoId', '')
            }}
          />
          <span><strong>Dividir entre presentes</strong><small>La parte del invitado se reparte entre los integrantes del hogar presentes.</small></span>
        </label>
        <label className="setup-radio-option">
          <input
            type="radio"
            name="guest-policy"
            checked={form.reglaInvitadoPorDefecto === 'ABSORBE_RESPONSABLE_FIJO'}
            onChange={() => updateForm('reglaInvitadoPorDefecto', 'ABSORBE_RESPONSABLE_FIJO')}
          />
          <span><strong>Un responsable fijo absorbe</strong><small>Una persona definida se hace cargo de la parte de invitados sin regla propia.</small></span>
        </label>
      </div>
      {form.reglaInvitadoPorDefecto === 'ABSORBE_RESPONSABLE_FIJO' && (
        <div className="form-group setup-fixed-responsible">
          <label htmlFor="default-guest-responsible">Responsable predeterminado</label>
          <select
            id="default-guest-responsible"
            className="select"
            value={form.responsableInvitadosPorDefectoId}
            onChange={event => updateForm('responsableInvitadosPorDefectoId', event.target.value)}
          >
            <option value="">Seleccionar integrante</option>
            {activeMembers.map(member => <option key={member.id} value={member.id}>{member.nombre || 'Sin nombre'}</option>)}
          </select>
        </div>
      )}

      <div className="setup-section-heading setup-subsection-heading">
        <div>
          <h3>Reglas reutilizables</h3>
          <p>Por ejemplo, asigna la parte de una visita frecuente a quien la invita.</p>
        </div>
        <button className="btn btn-secondary" type="button" onClick={addGuestRule}>Agregar invitado</button>
      </div>
      {form.reglasInvitado.length === 0 ? (
        <div className="setup-empty">No hay reglas reutilizables. Podrás definir una excepción al registrar un gasto.</div>
      ) : (
        <div className="setup-list">
          {form.reglasInvitado.map((rule, index) => (
            <div className="setup-guest-rule" key={rule.id}>
              <div className="setup-guest-rule-heading">
                <div className="form-group">
                  <label htmlFor={`guest-label-${rule.id}`}>Etiqueta o nombre del invitado</label>
                  <input
                    id={`guest-label-${rule.id}`}
                    className="input"
                    value={rule.etiqueta}
                    onChange={event => updateListItem('reglasInvitado', index, { etiqueta: event.target.value })}
                    placeholder="Ej.: Invitado de Ana"
                  />
                </div>
                <button
                  type="button"
                  className="btn-icon"
                  onClick={() => updateForm('reglasInvitado', form.reglasInvitado.filter((_, itemIndex) => itemIndex !== index))}
                >
                  Quitar regla
                </button>
              </div>
              <div className="setup-checkboxes">
                <span className="setup-row-label">Quién absorbe su parte</span>
                {form.integrantes.map(member => (
                  <label className={`setup-check-option${member.activo === false ? ' is-inactive' : ''}`} key={member.id}>
                    <input
                      type="checkbox"
                      checked={rule.absorbePorIds.includes(member.id)}
                      onChange={() => toggleGuestAbsorber(index, member.id)}
                    />
                    {member.nombre || 'Sin nombre'}{member.activo === false ? ' (inactivo)' : ''}
                  </label>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  )

  const renderCategories = () => (
    <section className="setup-section">
      <div className="setup-section-heading">
        <div>
          <h2>Categorías de gastos</h2>
          <p>Activa y personaliza las sugerencias o agrega categorías propias.</p>
        </div>
      </div>
      <div className="form-group setup-currency">
        <label htmlFor="house-currency">Moneda</label>
        <select
          id="house-currency"
          className="select"
          value={form.moneda}
          onChange={event => updateForm('moneda', event.target.value)}
        >
          <option value="">Seleccionar moneda</option>
          {CURRENCIES.map(currency => (
            <option key={currency.code} value={currency.code}>{currency.label}</option>
          ))}
          {form.moneda && !CURRENCIES.some(currency => currency.code === form.moneda) && (
            <option value={form.moneda}>{form.moneda} (moneda actual)</option>
          )}
        </select>
      </div>
      <div className="setup-category-groups">
        {CATEGORY_GROUPS.map(group => (
          <div className="setup-category-group" key={group.tipoBase}>
            <div className="setup-section-heading">
              <div>
                <h3>{group.titulo}</h3>
                <span className="setup-type-label">{group.tipoBase}</span>
              </div>
              <button className="btn-icon" type="button" onClick={() => addCategory(group.tipoBase)}>Agregar</button>
            </div>
            <div className="setup-list">
              {form.categorias.filter(category => category.tipoBase === group.tipoBase).map(category => {
                const index = form.categorias.findIndex(item => item.id === category.id)
                return (
                  <div className={`setup-category-row${category.activa === false ? ' is-inactive' : ''}`} key={category.id}>
                    <input
                      className="input"
                      value={category.nombre}
                      disabled={category.activa === false}
                      onChange={event => updateListItem('categorias', index, { nombre: event.target.value })}
                      aria-label={`Nombre de categoría ${category.nombre}`}
                      placeholder="Nombre de categoría"
                    />
                    <label className="setup-active-toggle">
                      <input
                        type="checkbox"
                        checked={category.activa !== false}
                        onChange={event => updateListItem('categorias', index, { activa: event.target.checked })}
                      />
                      Activa
                    </label>
                  </div>
                )
              })}
              {form.categorias.every(category => category.tipoBase !== group.tipoBase) && (
                <div className="setup-empty">No hay categorías en esta área.</div>
              )}
            </div>
          </div>
        ))}
      </div>
    </section>
  )

  if (loading) return <div className="app-state">Cargando ajustes…</div>
  if (loadError) {
    return (
      <div className="card setup-load-error">
        <h1 className="page-title">No se pudo cargar Ajustes</h1>
        <p className="page-description">{loadError}</p>
      </div>
    )
  }

  const stepContent = [renderMembers(), renderAbsorptions(), renderGuests(), renderCategories()]

  return (
    <div className={onboarding ? 'setup-page onboarding-page' : 'setup-page'}>
      <div className="setup-page-inner">
        <header className="setup-page-header">
          <div>
            <h1 className="page-title">{onboarding ? 'Configura tu hogar' : 'Ajustes del hogar'}</h1>
            <p className="page-description">
              {onboarding
                ? 'Completa estos pasos para empezar a registrar y distribuir los gastos.'
                : 'Administra integrantes, reglas, categorías y acceso desde la red local.'}
            </p>
          </div>
        </header>

        {onboarding ? (
          <div className="setup-stepper" aria-label="Pasos de configuración">
            {STEPS.map((label, index) => (
              <div className={`setup-step${index === step ? ' current' : ''}${index < step ? ' complete' : ''}`} key={label}>
                <span className="setup-step-number">{index < step ? '✓' : index + 1}</span>
                <span>{label}</span>
              </div>
            ))}
          </div>
        ) : (
          <div className="card network-card">
            <div>
              <h2>Acceso desde otra PC</h2>
              <p>Comparte esta dirección con otra computadora conectada a la misma red local.</p>
              {networkError && <p className="setup-inline-error">{networkError}</p>}
              {!networkError && networkInfo && (
                <div className="network-address">{networkInfo.url || 'No se detectó una dirección IPv4 local disponible.'}</div>
              )}
              {networkInfo?.interface && (
                <small className="setup-muted">Interfaz de red: {networkInfo.interface}</small>
              )}
            </div>
            <button
              type="button"
              className="btn"
              disabled={!networkInfo?.url}
              onClick={copyNetworkAddress}
            >
              {copied ? 'Dirección copiada' : 'Copiar dirección'}
            </button>
          </div>
        )}

        <div className="card setup-card">
          {onboarding ? (
            <div className="setup-step-content">
              <div className="setup-step-title">
                <span>Paso {step + 1} de {STEPS.length}</span>
                <h2>{STEPS[step]}</h2>
              </div>
              {stepContent[step]}
            </div>
          ) : (
            <div className="setup-settings-content">
              {stepContent.map((content, index) => (
                <div className="setup-settings-section" key={STEPS[index]}>{content}</div>
              ))}
            </div>
          )}

          {error && <div className="setup-error" role="alert">{error}</div>}
          {notice && <div className="setup-success" role="status">{notice}</div>}

          <div className="setup-actions">
            {onboarding ? (
              <>
                <button
                  className="btn btn-secondary"
                  type="button"
                  disabled={step === 0 || saving}
                  onClick={() => { setStep(current => current - 1); setError('') }}
                >
                  Anterior
                </button>
                <button className="btn" type="button" disabled={saving} onClick={goNext}>
                  {saving ? 'Guardando…' : step === STEPS.length - 1 ? 'Guardar y comenzar' : 'Continuar'}
                </button>
              </>
            ) : (
              <button className="btn" type="button" disabled={saving} onClick={save}>
                {saving ? 'Guardando…' : 'Guardar ajustes'}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
