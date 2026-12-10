import { useEffect, useMemo, useRef, useState } from 'react'
import { getConfiguracion, getNetworkInfo, saveConfiguracion } from '../api'
import { isCurrencyCode } from '../utils/formatMoney'
import QRCode from 'qrcode'

const STEPS = [
  'Personas',
  'Quién cubre',
  'Invitados',
  'Gastos',
]

const STEP_TITLES = [
  '¿Quiénes viven en la casa?',
  '¿Alguien se hace cargo de los gastos de otra persona?',
  '¿Qué pasa cuando vienen invitados a comer?',
  '¿Qué tipos de gastos quieren llevar?',
]

const CURRENCIES = [
  { code: 'ARS', label: 'Pesos argentinos (ARS)' },
  { code: 'USD', label: 'Dólares estadounidenses (USD)' },
]

const FRIENDLY_HOSTNAME = 'gastosHogar.local'

const CATEGORY_GROUPS = [
  {
    tipoBase: 'COMPRAS',
    titulo: 'Compras del hogar',
    descripcion: 'Comida y cosas para la casa',
    suggestions: [
      'Comida / Supermercado',
      'Picada y snacks',
      'Productos de limpieza',
      'Artículos para la casa',
    ],
  },
  {
    tipoBase: 'PRESTAMO_INFORMAL',
    titulo: 'Préstamos personales',
    descripcion: 'Dinero que una persona le presta a otra',
    suggestions: ['Préstamo personal / Gasto informal entre integrantes'],
  },
  {
    tipoBase: 'SERVICIOS',
    titulo: 'Servicios y gastos fijos',
    descripcion: 'Pagos habituales de la casa',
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
      return 'Completa quién cubre a quién en cada relación.'
    }
    if (rule.absorbidoId === rule.absorbeId) {
      return 'Una persona no puede cubrirse a sí misma.'
    }
    if (!memberById.has(rule.absorbidoId) || !memberById.has(rule.absorbeId)) {
      return 'Una relación apunta a una persona que ya no está en la lista.'
    }
    if (memberById.get(rule.absorbidoId).activo === false || memberById.get(rule.absorbeId).activo === false) {
      return 'Actualiza las relaciones con personas que ya no están incluidas en gastos nuevos.'
    }
    if (absorberByMember.has(rule.absorbidoId)) {
      return 'Cada persona puede tener un solo responsable para sus gastos.'
    }
    absorberByMember.set(rule.absorbidoId, rule.absorbeId)
  }

  for (const memberId of absorberByMember.keys()) {
    const visited = new Set()
    let current = memberId
    while (absorberByMember.has(current)) {
      if (visited.has(current)) return 'Estas relaciones forman un círculo. Ajusta quién cubre a quién para continuar.'
      visited.add(current)
      current = absorberByMember.get(current)
    }
    if (visited.has(current)) return 'Estas relaciones forman un círculo. Ajusta quién cubre a quién para continuar.'
  }
  return ''
}

function validateMembers(members) {
  const activeMembers = members.filter(member => member.activo !== false)
  if (activeMembers.length === 0) return 'Debe quedar al menos una persona en la lista.'
  const names = members.map(member => member.nombre.trim().toLocaleLowerCase())
  if (names.some(name => !name)) return 'Completa el nombre de cada integrante.'
  if (new Set(names).size !== names.length) return 'Los nombres de integrantes no pueden repetirse.'
  return ''
}

function validateGuestSettings(form) {
  const activeMembers = form.integrantes.filter(member => member.activo !== false)

  if (!['DIVIDIR_ENTRE_PRESENTES', 'ABSORBE_RESPONSABLE_FIJO'].includes(form.reglaInvitadoPorDefecto)) {
    return 'Elige cómo se reparte la parte de los invitados.'
  }
  if (form.reglaInvitadoPorDefecto === 'ABSORBE_RESPONSABLE_FIJO') {
    const responsible = activeMembers.find(member => member.id === form.responsableInvitadosPorDefectoId)
    if (!responsible) return 'Elige quién cubre la parte de los invitados.'
  }
  for (const rule of form.reglasInvitado) {
    if (!rule.etiqueta?.trim()) return 'Ponle un nombre a cada acceso rápido para invitados.'
    if (!rule.absorbePorIds?.length) return `Elige quién cubre la parte de "${rule.etiqueta}".`
    if (rule.absorbePorIds.some(id => !activeMembers.some(member => member.id === id))) {
      return `Elige personas que sigan participando en los gastos para "${rule.etiqueta}".`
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
  const [settingsTab, setSettingsTab] = useState('personas')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [saving, setSaving] = useState(false)
  const [networkInfo, setNetworkInfo] = useState(null)
  const [networkError, setNetworkError] = useState('')
  const [qrDataUrl, setQrDataUrl] = useState('')
  const [copied, setCopied] = useState(false)
  const [hasAbsorptionRules, setHasAbsorptionRules] = useState(
    (initialConfiguration?.reglasAbsorcion || []).length > 0
  )
  const memberInputs = useRef([])
  const activeMembers = useMemo(
    () => form.integrantes.filter(member => member.activo !== false),
    [form.integrantes]
  )

  useEffect(() => {
    if (initialConfiguration) {
      setForm(createForm(initialConfiguration, onboarding))
      setHasAbsorptionRules((initialConfiguration.reglasAbsorcion || []).length > 0)
      setLoading(false)
      return
    }

    let cancelled = false
    getConfiguracion()
      .then(configuration => {
        if (!cancelled) {
          setForm(createForm(configuration, false))
          setHasAbsorptionRules((configuration.reglasAbsorcion || []).length > 0)
        }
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
        if (!cancelled) {
          setNetworkInfo(info)
          if (info?.url) {
            QRCode.toDataURL(info.url, {
              width: 220,
              margin: 1,
              color: {
                dark: '#0a101b',
                light: '#f8fafc',
              },
            })
              .then(dataUrl => {
                if (!cancelled) setQrDataUrl(dataUrl)
              })
              .catch(() => {
                if (!cancelled) setQrDataUrl('')
              })
          }
        }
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

  const addMember = () => {
    const nextIndex = form.integrantes.length
    updateForm('integrantes', [
      ...form.integrantes,
      { id: makeId('member'), nombre: '', esPermanente: true, activo: true },
    ])
    window.setTimeout(() => memberInputs.current[nextIndex]?.focus(), 0)
  }

  const handleMemberKeyDown = (event, index) => {
    if (event.key !== 'Enter') return
    event.preventDefault()
    if (!form.integrantes[index].nombre.trim()) return
    if (index < form.integrantes.length - 1) {
      memberInputs.current[index + 1]?.focus()
    } else {
      addMember()
    }
  }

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

  const addAbsorptionRule = () => {
    setHasAbsorptionRules(true)
    updateForm('reglasAbsorcion', [
      ...form.reglasAbsorcion,
      { id: makeId('absorption'), absorbidoId: '', absorbeId: '' },
    ])
  }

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
        ? hasAbsorptionRules && form.reglasAbsorcion.length === 0
          ? 'Agrega al menos una relación o selecciona que cada persona cubre sus propios gastos.'
          : validateAbsorptions(form.reglasAbsorcion, form.integrantes)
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
    const port = networkInfo?.port || 3001
    const friendlyUrl = `http://${FRIENDLY_HOSTNAME}:${port}`
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(friendlyUrl)
      } else {
        const field = document.createElement('textarea')
        field.value = friendlyUrl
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
          <h2>¿Quiénes viven en la casa?</h2>
          <p>{onboarding ? 'Escribe un nombre por persona. Presiona Enter para agregar la siguiente.' : 'Puedes dejar de incluir a alguien en los gastos nuevos sin perder sus cuentas anteriores.'}</p>
        </div>
        <button className="btn btn-secondary" type="button" onClick={addMember}>+ Agregar persona</button>
      </div>
      <div className="setup-list">
        {form.integrantes.map((member, index) => (
          <div className={`setup-member-row config-member-row${member.activo === false ? ' is-inactive' : ''}`} key={member.id}>
            <span className="person-avatar config-person-avatar" aria-hidden="true">
              {member.nombre.trim().charAt(0).toLocaleUpperCase() || index + 1}
            </span>
            <input
              ref={element => { memberInputs.current[index] = element }}
              id={`member-${member.id}`}
              className="input"
              value={member.nombre}
              disabled={member.activo === false}
              onChange={event => updateMember(index, { nombre: event.target.value })}
              onKeyDown={event => onboarding && handleMemberKeyDown(event, index)}
              placeholder="Nombre o apodo"
              aria-label={`Nombre de la persona ${index + 1}`}
            />
            {onboarding ? (
              <button
                type="button"
                className="btn-icon setup-remove-person"
                disabled={form.integrantes.length === 1}
                onClick={() => removeMemberRow(index)}
                aria-label={`Quitar a ${member.nombre || `la persona ${index + 1}`}`}
                title="Quitar persona"
              >
                ✕
              </button>
            ) : (
              <button
                type="button"
                className={member.activo === false ? 'btn btn-secondary' : 'btn btn-danger'}
                onClick={() => removeMemberRow(index)}
              >
                {member.activo === false ? 'Volver a incluir' : 'Quitar de gastos nuevos'}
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
          <h2>¿Alguien se hace cargo de los gastos de otra persona?</h2>
          <p>Una misma persona puede cubrir los gastos de varias.</p>
        </div>
      </div>
      {onboarding && (
        <div className="setup-choice-row" role="group" aria-label="¿Alguien cubre los gastos de otra persona?">
          <button
            type="button"
            className={`setup-choice-card${hasAbsorptionRules ? ' selected' : ''}`}
            aria-pressed={hasAbsorptionRules}
            onClick={() => setHasAbsorptionRules(true)}
          >
            <span className="choice-indicator">Sí</span>
            <span>Alguien cubre los gastos de otra persona</span>
          </button>
          <button
            type="button"
            className={`setup-choice-card${!hasAbsorptionRules ? ' selected' : ''}`}
            aria-pressed={!hasAbsorptionRules}
            onClick={() => {
              setHasAbsorptionRules(false)
              updateForm('reglasAbsorcion', [])
            }}
          >
            <span className="choice-indicator">No</span>
            <span>Cada persona se hace cargo de su parte</span>
          </button>
        </div>
      )}
      {(!onboarding || hasAbsorptionRules) && (
        <>
          {form.reglasAbsorcion.length === 0 ? (
            <div className="setup-empty">Todavía no agregaste a alguien que cubra los gastos de otra persona.</div>
          ) : (
            <div className="setup-list">
              {form.reglasAbsorcion.map((rule, index) => (
                <div className="setup-rule-card" key={rule.id}>
                  <div className="setup-rule-person">
                    <label htmlFor={`absorber-${rule.id}`}>Responsable</label>
                    <select
                      id={`absorber-${rule.id}`}
                      className="select"
                      value={rule.absorbeId}
                      onChange={event => updateListItem('reglasAbsorcion', index, { absorbeId: event.target.value })}
                    >
                      <option value="">Elegir persona</option>
                      {activeMembers.map(member => (
                        <option key={member.id} value={member.id}>{member.nombre || 'Sin nombre'}</option>
                      ))}
                    </select>
                  </div>
                  <span className="setup-rule-verb">cubre a</span>
                  <div className="setup-rule-person">
                    <label htmlFor={`absorbed-${rule.id}`}>Persona</label>
                    <select
                      id={`absorbed-${rule.id}`}
                      className="select"
                      value={rule.absorbidoId}
                      onChange={event => updateListItem('reglasAbsorcion', index, { absorbidoId: event.target.value })}
                    >
                      <option value="">Elegir persona</option>
                      {form.integrantes.map(member => (
                        <option key={member.id} value={member.id}>
                          {member.nombre || 'Sin nombre'}{member.activo === false ? ' · Ya no participa en gastos nuevos' : ''}
                        </option>
                      ))}
                    </select>
                  </div>
                  <button
                    type="button"
                    className="btn-icon setup-remove-person"
                    onClick={() => updateForm('reglasAbsorcion', form.reglasAbsorcion.filter((_, itemIndex) => itemIndex !== index))}
                    aria-label={`Quitar relación ${index + 1}`}
                    title="Quitar relación"
                  >
                    ✕
                  </button>
                </div>
              ))}
            </div>
          )}
          <button className="btn btn-secondary setup-add-rule" type="button" onClick={addAbsorptionRule}>
            + Agregar quién cubre a quién
          </button>
        </>
      )}
    </section>
  )

  const renderGuests = () => (
    <section className="setup-section">
      <div className="setup-section-heading">
        <div>
          <h2>¿Qué pasa cuando vienen invitados a comer?</h2>
          <p>Elige cómo se reparte su parte. Luego podrás cambiarlo para una comida puntual.</p>
        </div>
      </div>
      <div className="setup-choice-row" role="group" aria-label="Cómo repartir los gastos de invitados">
        <button
          type="button"
          className={`setup-choice-card${form.reglaInvitadoPorDefecto === 'DIVIDIR_ENTRE_PRESENTES' ? ' selected' : ''}`}
          aria-pressed={form.reglaInvitadoPorDefecto === 'DIVIDIR_ENTRE_PRESENTES'}
          onClick={() => {
            updateForm('reglaInvitadoPorDefecto', 'DIVIDIR_ENTRE_PRESENTES')
            updateForm('responsableInvitadosPorDefectoId', '')
          }}
        >
          <span className="choice-indicator">Todos</span>
          <strong>Se divide entre quienes comieron</strong>
          <small>La parte del invitado se reparte entre las personas de la casa que participaron.</small>
        </button>
        <button
          type="button"
          className={`setup-choice-card${form.reglaInvitadoPorDefecto === 'ABSORBE_RESPONSABLE_FIJO' ? ' selected' : ''}`}
          aria-pressed={form.reglaInvitadoPorDefecto === 'ABSORBE_RESPONSABLE_FIJO'}
          onClick={() => updateForm('reglaInvitadoPorDefecto', 'ABSORBE_RESPONSABLE_FIJO')}
        >
          <span className="choice-indicator">Una persona</span>
          <strong>Alguien cubre la parte del invitado</strong>
          <small>Elige quién se hace cargo cuando no indiques otra cosa.</small>
        </button>
      </div>
      {form.reglaInvitadoPorDefecto === 'ABSORBE_RESPONSABLE_FIJO' && (
        <div className="form-group setup-fixed-responsible">
          <label htmlFor="default-guest-responsible">¿Quién cubre la parte?</label>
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
          <h3>Accesos rápidos para invitados frecuentes</h3>
          <p>Por ejemplo, guarda quién suele cubrir la parte de una visita frecuente.</p>
        </div>
        <button className="btn btn-secondary" type="button" onClick={addGuestRule}>+ Guardar acceso rápido</button>
      </div>
      {form.reglasInvitado.length === 0 ? (
        <div className="setup-empty">No hay accesos rápidos todavía. Puedes definir quién cubre cada visita al cargar un gasto.</div>
      ) : (
        <div className="setup-list">
          {form.reglasInvitado.map((rule, index) => (
            <div className="setup-guest-rule" key={rule.id}>
              <div className="setup-guest-rule-heading">
                <div className="form-group">
                  <label htmlFor={`guest-label-${rule.id}`}>Nombre para reconocer a este invitado</label>
                  <input
                    id={`guest-label-${rule.id}`}
                    className="input"
                    value={rule.etiqueta}
                    onChange={event => updateListItem('reglasInvitado', index, { etiqueta: event.target.value })}
                    placeholder="Ej.: Amiga de la familia"
                  />
                </div>
                <button
                  type="button"
                  className="btn-icon"
                  onClick={() => updateForm('reglasInvitado', form.reglasInvitado.filter((_, itemIndex) => itemIndex !== index))}
                >
                  ✕
                </button>
              </div>
              <div className="setup-guest-cover">
                <span className="setup-row-label">¿Quién cubre su parte?</span>
                <div className="setup-person-pills">
                  {activeMembers.map(member => {
                    const selected = rule.absorbePorIds.includes(member.id)
                    return (
                      <button
                        type="button"
                        key={member.id}
                        className={`member-choice-pill${selected ? ' selected' : ''}`}
                        aria-pressed={selected}
                        onClick={() => toggleGuestAbsorber(index, member.id)}
                      >
                        <span className="mini-avatar">{member.nombre.charAt(0).toLocaleUpperCase()}</span>
                        {member.nombre}
                      </button>
                    )
                  })}
                </div>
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
                <p>{group.descripcion}</p>
              </div>
              <button className="btn btn-secondary" type="button" onClick={() => addCategory(group.tipoBase)}>+ Agregar</button>
            </div>
            <div className="setup-list">
              {form.categorias.filter(category => category.tipoBase === group.tipoBase).map(category => {
                const index = form.categorias.findIndex(item => item.id === category.id)
                const included = category.activa !== false
                return (
                  <div className={`setup-category-card${included ? ' included' : ''}`} key={category.id}>
                    <div className="setup-category-name">
                      <input
                        className="input"
                        value={category.nombre}
                        disabled={!included}
                        onChange={event => updateListItem('categorias', index, { nombre: event.target.value })}
                        aria-label={`Nombre de categoría ${category.nombre}`}
                        placeholder="Nombre de categoría"
                      />
                      <span>{included ? 'Se incluirá en los gastos' : 'No se usará en gastos nuevos'}</span>
                    </div>
                    <button
                      type="button"
                      className={`category-toggle${included ? ' selected' : ''}`}
                      aria-pressed={included}
                      onClick={() => updateListItem('categorias', index, { activa: !included })}
                    >
                      {included ? 'Incluida' : 'Incluir'}
                    </button>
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

  const renderNetworkAccess = () => (
    <section className="network-settings-panel">
      <div className="network-settings-copy">
        <span className="settings-eyebrow">Acceso en casa</span>
        <h2>Otra computadora en casa</h2>
        <p>Para abrir esta app desde otra computadora conectada al mismo Wi-Fi, entrá a esta dirección:</p>
        {networkError && <p className="setup-inline-error" role="alert">{networkError}</p>}
        {!networkError && (
          <>
            {qrDataUrl && (
              <div className="network-qr-card">
                <img src={qrDataUrl} alt="Código QR para abrir Gastos del Hogar" />
                <div>
                  <strong>Escaneá desde el celular</strong>
                  <span>La cámara abrirá la aplicación en el mismo Wi-Fi.</span>
                </div>
              </div>
            )}
            <div className="friendly-network-address">
              <span>Nombre para abrir</span>
              <strong>{networkInfo ? `http://${FRIENDLY_HOSTNAME}:${networkInfo.port || 3001}` : 'Buscando el acceso…'}</strong>
            </div>
            {networkInfo?.url && (
              <div className="network-address network-address-fallback">
                Dirección alternativa: {networkInfo.url}
              </div>
            )}
          </>
        )}
        <p className="network-help">
          Si el nombre no abre, usá la dirección alternativa. La computadora principal debe permanecer encendida.
        </p>
      </div>
      <button
        type="button"
        className="btn"
        disabled={!networkInfo?.url}
        onClick={copyNetworkAddress}
      >
        {copied ? 'Copiada' : 'Copiar'}
      </button>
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
  const settingsTabs = [
    { id: 'personas', label: 'Personas', content: stepContent[0] },
    { id: 'reparto', label: 'Reglas de reparto', content: <>{stepContent[1]}{stepContent[2]}</> },
    { id: 'categorias', label: 'Categorías', content: stepContent[3] },
    { id: 'red', label: 'Otra PC en casa', content: renderNetworkAccess() },
  ]
  const activeSettingsTab = settingsTabs.find(tab => tab.id === settingsTab) || settingsTabs[0]

  return (
    <div className={onboarding ? 'setup-page onboarding-page' : 'setup-page'}>
      <div className="setup-page-inner">
        <header className="setup-page-header">
          <div>
            <h1 className="page-title">{onboarding ? 'Preparemos la casa' : 'Configuración'}</h1>
            <p className="page-description">
              {onboarding
                ? 'Te guiaremos paso a paso. Puedes cambiar todo esto más adelante.'
                : 'Personas, formas de repartir los gastos y acceso desde otra computadora.'}
            </p>
          </div>
        </header>

        {onboarding ? (
          <div className="setup-progress">
            <div className="setup-progress-heading">
              <span>Paso {step + 1} de {STEPS.length}</span>
              <strong>{STEP_TITLES[step]}</strong>
            </div>
            <div
              className="setup-progress-track"
              role="progressbar"
              aria-label="Avance de la configuración"
              aria-valuemin="1"
              aria-valuemax={STEPS.length}
              aria-valuenow={step + 1}
              aria-valuetext={`Paso ${step + 1} de ${STEPS.length}`}
            >
              <span style={{ width: `${((step + 1) / STEPS.length) * 100}%` }} />
            </div>
            <div className="setup-stepper" aria-hidden="true">
              {STEPS.map((label, index) => (
                <span className={`setup-step-label${index === step ? ' current' : ''}${index < step ? ' complete' : ''}`} key={label}>
                  {index < step ? '✓ ' : ''}{label}
                </span>
              ))}
            </div>
          </div>
        ) : null}

        <div className="card setup-card">
          {onboarding ? (
            <div className="setup-step-content">
              <div className="setup-step-title"><h2>{STEP_TITLES[step]}</h2></div>
              {stepContent[step]}
            </div>
          ) : (
            <div className="setup-settings-content">
              <div className="setup-tabs" role="tablist" aria-label="Secciones de configuración">
                {settingsTabs.map(tab => (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={settingsTab === tab.id}
                    aria-controls={`settings-panel-${tab.id}`}
                    className={`setup-tab${settingsTab === tab.id ? ' selected' : ''}`}
                    onClick={() => setSettingsTab(tab.id)}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
              <div
                id={`settings-panel-${activeSettingsTab.id}`}
                className="setup-tab-panel"
                role="tabpanel"
              >
                {activeSettingsTab.content}
              </div>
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
                {saving ? 'Guardando…' : 'Guardar cambios'}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
