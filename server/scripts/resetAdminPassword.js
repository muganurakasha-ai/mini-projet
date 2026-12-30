import bcrypt from 'bcryptjs'
import { query, pool } from '../src/db.js'

function argument(name) {
  const prefix = `--${name}=`
  const item = process.argv.slice(2).find(value => value.startsWith(prefix))
  return item ? item.slice(prefix.length).trim() : ''
}

try {
  const username = argument('username') || String(process.env.ADMIN_USERNAME || '').trim()
  const password = String(process.env.ADMIN_PASSWORD || '')
  if (!username) throw new Error('Set ADMIN_USERNAME in server/.env or pass --username=<existing-admin-username>.')
  if (password.length < 12 || /^(CHANGE_ME|REPLACE_WITH|YOUR_)/i.test(password)) {
    throw new Error('Set a private ADMIN_PASSWORD of at least 12 characters in server/.env before running this command.')
  }

  const rows = await query(
    `SELECT user_id AS userId, username, role FROM users WHERE username=? LIMIT 1`,
    [username],
  )
  const user = rows[0]
  if (!user) {
    const admins = await query(`SELECT username FROM users WHERE role='ADMIN' ORDER BY user_id`)
    if (!admins.length) {
      throw new Error('No administrator exists yet. Start the API once to create the initial administrator from server/.env, then run this reset command.')
    }
    const found = admins.map(row => row.username).join(', ')
    throw new Error(`No account named "${username}" was found. Existing administrator username(s): ${found}. Run again using npm run admin:reset -- --username=<one-of-these-usernames>.`)
  }
  if (user.role !== 'ADMIN') throw new Error(`"${username}" belongs to role ${user.role}, not ADMIN. No changes were made.`)

  const passwordHash = await bcrypt.hash(password, 12)
  const result = await query(
    `UPDATE users SET password_hash=?, account_status='ACTIVE', must_change_password=1 WHERE user_id=? AND role='ADMIN'`,
    [passwordHash, user.userId],
  )
  if (!result.affectedRows) throw new Error('The administrator account was not updated. No rows were affected.')
  console.log(`Administrator password reset successfully for username "${username}".`)
  console.log('Sign in using this exact username and the ADMIN_PASSWORD currently stored in server/.env.')
  console.log('You will be required to change the password after signing in.')
} catch (error) {
  console.error(`[ParkWise] Admin password reset failed: ${error.message}`)
  process.exitCode = 1
} finally {
  await pool.end().catch(() => {})
}
