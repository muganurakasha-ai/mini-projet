/** Canonical lookup values for the login form's username/email/phone/ID field. */
export function buildLoginLookup(identifier) {
  const raw = String(identifier || '').trim()
  const compact = raw.replace(/[\s()-]/g, '')
  const phone = /^\d{10}$/.test(compact)
    ? `+91${compact}`
    : /^\+\d{8,15}$/.test(compact) ? compact : null
  return {
    username: raw.toLowerCase(),
    email: raw.toLowerCase(),
    phone,
    institutionalId: raw.toUpperCase(),
  }
}
