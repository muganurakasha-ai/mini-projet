import bcrypt from 'bcryptjs'
import { query } from '../db.js'

/**
 * Create the environment-configured administrator only when the users table
 * contains no administrator. Never overwrite an existing admin password on
 * every API restart: credentials live in MySQL after first bootstrap.
 */
export async function ensureInitialAdmin() {
  const username = String(process.env.ADMIN_USERNAME || '').trim()
  const password = String(process.env.ADMIN_PASSWORD || '')
  const email = String(process.env.ADMIN_EMAIL || '').trim().toLowerCase()
  const name = String(process.env.ADMIN_NAME || '').trim()

  if (!username || !password || !email || !name) {
    throw new Error('Initial administrator details are incomplete. Configure ADMIN_USERNAME, ADMIN_PASSWORD, ADMIN_EMAIL and ADMIN_NAME in server/.env.')
  }
  if (password.length < 12) throw new Error('ADMIN_PASSWORD must contain at least 12 characters.')

  // First check the configured username specifically. The previous OR query
  // could find an unrelated admin and silently skip creation of this account.
  const configuredAccount = await query(
    `SELECT user_id AS userId, role FROM users WHERE username=? LIMIT 1`,
    [username],
  )
  if (configuredAccount.length) {
    if (configuredAccount[0].role !== 'ADMIN') {
      throw new Error(`ADMIN_USERNAME "${username}" is already assigned to a non-administrator account. Choose a different ADMIN_USERNAME in server/.env.`)
    }
    return { created: false, username, reason: 'configured-admin-exists' }
  }

  const admins = await query(`SELECT username FROM users WHERE role='ADMIN' ORDER BY user_id`)
  if (admins.length) {
    const names = admins.map(row => row.username).filter(Boolean).join(', ')
    console.warn(`[ParkWise] An administrator already exists (${names}), but ADMIN_USERNAME "${username}" does not match it. The existing password is stored in MySQL and is not changed from .env. Run "npm run admin:status" and then "npm run admin:reset -- --username=<existing-username>" to reset it deliberately.`)
    return { created: false, username, reason: 'different-admin-exists', existingUsernames: admins.map(row => row.username) }
  }

  const passwordHash = await bcrypt.hash(password, 12)
  await query(
    `INSERT INTO users (username,institutional_id,full_name,email,password_hash,role,department,account_status,must_change_password)
     VALUES (?,?,?,?,?,'ADMIN','Administration','ACTIVE',1)`,
    [username, 'ADMIN-ROOT', name, email, passwordHash],
  )
  console.log(`Initial administrator created for username "${username}". Change the password after first sign-in.`)
  return { created: true, username, reason: 'created' }
}
