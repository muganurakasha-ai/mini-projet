import crypto from 'node:crypto'

/** Opaque random tokens for QR passes and QR passes and other random credentials. */
export function randomToken() {
  return crypto.randomBytes(32).toString('hex')
}

/** Temporary password shown once to an administrator for manual hand-off. */
export function makeTemporaryPassword() {
  return `PW-${crypto.randomBytes(12).toString('base64url')}`
}

export function mysqlDate(value) {
  return new Date(value).toISOString().slice(0, 19).replace('T', ' ')
}
