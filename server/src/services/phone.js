/** Normalize a contact number for storage and roster matching. A stored number
 * is contact information only; ParkWise does not claim to verify ownership. */
export function normalizePhone(value) {
  const raw = String(value || '').trim().replace(/[\s()-]/g, '')
  if (/^\d{10}$/.test(raw)) return `+91${raw}`
  if (/^\+\d{8,15}$/.test(raw)) return raw
  throw Object.assign(new Error('Enter a valid contact number with country code, e.g. +919876543210.'), { status: 400 })
}
