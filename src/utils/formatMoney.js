export function isCurrencyCode(value) {
  const code = String(value || '').trim().toUpperCase()
  if (!/^[A-Z]{3}$/.test(code)) return false
  try {
    new Intl.NumberFormat(undefined, { style: 'currency', currency: code })
    return true
  } catch {
    return false
  }
}

export function formatMoney(value, currency) {
  const code = String(currency || '').trim().toUpperCase()
  if (!isCurrencyCode(code)) throw new Error('Configura un código de moneda válido.')
  return new Intl.NumberFormat(undefined, {
    style: 'currency',
    currency: code,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number(value) || 0)
}
