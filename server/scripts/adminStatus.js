import { query, pool } from '../src/db.js'

try {
  const admins = await query(
    `SELECT user_id AS userId, username, full_name AS fullName, email, account_status AS accountStatus, must_change_password AS mustChangePassword, created_at AS createdAt
     FROM users WHERE role='ADMIN' ORDER BY user_id`,
  )
  if (!admins.length) {
    console.log('No administrator accounts exist in the configured MySQL database.')
  } else {
    console.log('Administrator accounts in the configured MySQL database:')
    console.table(admins.map(row => ({
      userId: row.userId, username: row.username, fullName: row.fullName,
      email: row.email, accountStatus: row.accountStatus,
      mustChangePassword: Boolean(row.mustChangePassword), createdAt: row.createdAt,
    })))
    console.log('Use the exact username shown above in the Administrator sign-in tab.')
  }
} catch (error) {
  console.error(`[ParkWise] Could not read administrator accounts: ${error.code || 'UNKNOWN'} ${error.message}`)
  process.exitCode = 1
} finally {
  await pool.end().catch(() => {})
}
