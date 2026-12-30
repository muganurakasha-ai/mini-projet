import { Router } from 'express'
import bcrypt from 'bcryptjs'
import { query, withTransaction } from '../db.js'
import { signSession, authenticate } from '../middleware/auth.js'
import { normalizePhone } from '../services/phone.js'
import { buildLoginLookup } from '../services/identity.js'

const router = Router()
const asyncRoute = fn => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next)

const publicUser = user => ({
  userId: Number(user.userId), username: user.username, institutionalId: user.institutionalId,
  fullName: user.fullName, email: user.email, phone: user.phone, role: user.role,
  department: user.department, accountStatus: user.accountStatus,
  accessibilityApproved: Boolean(user.accessibilityApproved), mustChangePassword: Boolean(user.mustChangePassword),
})

const userSelect = `SELECT user_id AS userId,username,institutional_id AS institutionalId,full_name AS fullName,email,phone,role,department,account_status AS accountStatus,accessibility_approved AS accessibilityApproved,must_change_password AS mustChangePassword,password_hash AS passwordHash FROM users`
const getUserById = async id => (await query(`${userSelect} WHERE user_id=? LIMIT 1`, [id]))[0]

router.post('/login', asyncRoute(async (req, res) => {
  const identifier = String(req.body?.identifier || '').trim()
  const password = String(req.body?.password || '')
  const mode = String(req.body?.mode || 'CUSTOMER').toUpperCase()
  if (!identifier || !password) return res.status(400).json({ message: 'Enter your username/email/phone and password.' })
  if (!['ADMIN', 'CUSTOMER'].includes(mode)) return res.status(400).json({ message: 'Choose either customer or administrator sign-in.' })

  const lookup = buildLoginLookup(identifier)
  const rows = await query(
    `${userSelect} WHERE LOWER(username)=? OR LOWER(email)=? OR phone=? OR UPPER(institutional_id)=? LIMIT 1`,
    [lookup.username, lookup.email, lookup.phone, lookup.institutionalId],
  )
  const user = rows[0]
  if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
    return res.status(401).json({ message: 'The sign-in details are incorrect.' })
  }
  if (user.accountStatus !== 'ACTIVE') {
    const message = user.accountStatus === 'PENDING_APPROVAL'
      ? 'Your account is waiting for campus administrator approval.'
      : 'This account is suspended or inactive. Contact campus administration.'
    return res.status(403).json({ message })
  }
  if (mode === 'ADMIN' && user.role !== 'ADMIN') return res.status(403).json({ message: 'This account is not authorised for the administrator portal.' })
  if (mode !== 'ADMIN' && user.role === 'ADMIN') return res.status(403).json({ message: 'Administrator accounts must use administrator sign-in.' })

  await query(`UPDATE users SET last_login_at=UTC_TIMESTAMP() WHERE user_id=?`, [user.userId])
  const token = signSession(user)
  res.json({ token, user: publicUser(user), redirectTo: user.role === 'ADMIN' ? '/' : '/customer' })
}))

router.post('/register', asyncRoute(async (req, res) => {
  const fullName = String(req.body?.fullName || '').trim()
  const email = String(req.body?.email || '').trim().toLowerCase()
  const phone = normalizePhone(req.body?.phone)
  const department = String(req.body?.department || '').trim() || null
  const password = String(req.body?.password || '')
  const role = String(req.body?.role || 'STUDENT').toUpperCase()
  const institutionalIdInput = String(req.body?.institutionalId || '').trim().toUpperCase().replace(/\s+/g, '')
  const hostName = String(req.body?.hostName || '').trim()
  const visitPurpose = String(req.body?.visitPurpose || '').trim()
  const visitDate = String(req.body?.visitDate || '').trim()

  if (!fullName || !email || !password) return res.status(400).json({ message: 'Name, email and password are required.' })
  if (!['STUDENT', 'FACULTY', 'PRINCIPAL', 'VISITOR'].includes(role)) return res.status(400).json({ message: 'Choose a valid campus account category.' })
  if (password.length < 10) return res.status(400).json({ message: 'Use a password with at least 10 characters.' })

  let institutionalId = institutionalIdInput
  let roster = null
  if (['STUDENT', 'FACULTY', 'PRINCIPAL'].includes(role)) {
    if (!institutionalId) return res.status(400).json({ message: role === 'STUDENT' ? 'Enter your official USN or student roll number.' : 'Enter your official employee / staff ID.' })
    const rows = await query(
      `SELECT institutional_id AS institutionalId
       FROM institutional_roster
       WHERE UPPER(institutional_id)=? AND approved_role=? AND is_active=1
       LIMIT 1`,
      [institutionalId, role],
    )
    roster = rows[0]
    if (!roster) return res.status(403).json({ message: `This ${role === 'STUDENT' ? 'USN/roll number' : 'employee ID'} is not present in the active institutional register for the selected account category.` })
    institutionalId = roster.institutionalId
  } else {
    if (!hostName || !visitPurpose || !/^\d{4}-\d{2}-\d{2}$/.test(visitDate) || visitDate < new Date().toISOString().slice(0, 10)) {
      return res.status(400).json({ message: 'Visitors must provide the campus host, visit purpose and a valid future or current visit date.' })
    }
    institutionalId = `VIS-${Date.now().toString(36).toUpperCase()}`
  }

  const passwordHash = await bcrypt.hash(password, 12)
  const verifiedName = fullName
  const verifiedEmail = email
  let createdUserId
  try {
    createdUserId = await withTransaction(async connection => {
      if (['STUDENT','FACULTY','PRINCIPAL'].includes(role)) {
        const [lockedRoster] = await connection.execute(
          `SELECT roster_id FROM institutional_roster
           WHERE institutional_id=? AND approved_role=? AND is_active=1 FOR UPDATE`,
          [institutionalId, role],
        )
        if (!lockedRoster.length) throw Object.assign(new Error('This institutional identifier was disabled while registration was in progress.'), { status: 403 })
      }

      const [existing] = await connection.execute(
        `SELECT user_id FROM users WHERE email=? OR phone=? OR institutional_id=? LIMIT 1 FOR UPDATE`,
        [verifiedEmail, phone, institutionalId],
      )
      if (existing.length) throw Object.assign(new Error('An account already exists with this email, phone number or institutional ID.'), { status: 409, code: 'ACCOUNT_ALREADY_EXISTS' })

      // A student with an active matching institutional roster record is
      // activated automatically. Visitors still require host approval.
      const accountStatus = role === 'VISITOR' ? 'PENDING_APPROVAL' : 'ACTIVE'
      const [result] = await connection.execute(
        `INSERT INTO users (username,institutional_id,full_name,email,phone,password_hash,role,department,account_status)
         VALUES (?,?,?,?,?,?,?,?,?)`,
        [verifiedEmail, institutionalId, verifiedName, verifiedEmail, phone, passwordHash, role, department || (role === 'VISITOR' ? 'Visitor' : null), accountStatus],
      )

      if (role === 'VISITOR') {
        await connection.execute(
          `INSERT INTO visitor_requests (user_id,host_name,visit_purpose,visit_date) VALUES (?,?,?,?)`,
          [result.insertId, hostName, visitPurpose, visitDate],
        )
        await connection.execute(
          `INSERT INTO notifications (user_id,title,message,notification_type)
           SELECT user_id,?,?, 'ACCESS' FROM users WHERE role='ADMIN' AND account_status='ACTIVE'`,
          ['Visitor access request awaiting review', `${verifiedName} has requested campus access for ${visitDate}. Host: ${hostName}. Purpose: ${visitPurpose}.`],
        )
      } else {
        const idLabel = role === 'STUDENT' ? 'USN' : 'employee ID'
        const roleLabel = role === 'PRINCIPAL' ? 'Principal' : role === 'FACULTY' ? 'Faculty' : 'Student'
        await connection.execute(
          `INSERT INTO notifications (user_id,title,message,notification_type) VALUES (?,?,?,'ACCESS')`,
          [result.insertId, `${roleLabel} account activated`, `Your ${idLabel} ${institutionalId} matched the active institutional register. Your ParkWise account is active.`],
        )
        await connection.execute(
          `INSERT INTO notifications (user_id,title,message,notification_type)
           SELECT user_id,?,?, 'ACCESS' FROM users WHERE role='ADMIN' AND account_status='ACTIVE'`,
          [`${roleLabel} account created from institutional register`, `${verifiedName} (${institutionalId}) created an account using an active ${roleLabel.toLowerCase()} register entry.`],
        )
      }
      return result.insertId
    })
  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY') return res.status(409).json({ message: 'An account already exists with this email, phone number or institutional ID.' })
    throw error
  }

  if (['STUDENT','FACULTY','PRINCIPAL'].includes(role)) {
    const createdUser = await getUserById(createdUserId)
    await query(`UPDATE users SET last_login_at=UTC_TIMESTAMP() WHERE user_id=?`, [createdUserId])
    const token = signSession(createdUser)
    return res.status(201).json({
      token,
      user: publicUser(createdUser),
      redirectTo: '/customer',
      requiresApproval: false,
      message: `Your ${role === 'STUDENT' ? 'USN' : 'employee ID'} matched the active institutional register. Your ${role.toLowerCase()} account has been created and activated.`,
    })
  }

  return res.status(201).json({
    requiresApproval: true,
    message: 'Your visitor request has been submitted. A campus administrator must approve the host and visit details before you can sign in.',
  })
}))

/** Password recovery is handled manually by campus administration; no external identity provider is required. */
router.post('/forgot-password/request', (_req, res) => res.json({ message: 'Self-service reset is unavailable because this campus deployment has no verified email/SMS provider. Contact the campus IT administrator for an identity-checked password reset.' }))

router.get('/me', authenticate, (req, res) => res.json({ user: publicUser(req.user) }))

router.put('/profile', authenticate, asyncRoute(async (req, res) => {
  const fullName = String(req.body?.fullName || '').trim()
  const email = String(req.body?.email || '').trim().toLowerCase()
  const department = String(req.body?.department || '').trim() || null
  if (!fullName || !email) return res.status(400).json({ message: 'Name and email are required.' })
  const duplicate = await query(`SELECT user_id FROM users WHERE email=? AND user_id<>? LIMIT 1`, [email, req.user.userId])
  if (duplicate.length) return res.status(409).json({ message: 'That email address is already in use.' })
  await query(`UPDATE users SET full_name=?,email=?,department=? WHERE user_id=?`, [fullName, email, department, req.user.userId])
  const user = await getUserById(req.user.userId)
  res.json({ user: publicUser(user), message: 'Profile updated.' })
}))

router.put('/profile/phone', authenticate, asyncRoute(async (req, res) => {
  const phone = normalizePhone(req.body?.phone)
  const currentPassword = String(req.body?.currentPassword || '')
  if (!currentPassword) return res.status(400).json({ message: 'Enter your current password to change the contact number.' })
  const user = await getUserById(req.user.userId)
  if (!await bcrypt.compare(currentPassword, user.passwordHash)) {
    return res.status(403).json({ message: 'Your current password is incorrect. The contact number was not changed.' })
  }
  if (phone === user.phone) return res.status(400).json({ message: 'That is already your registered contact number.' })
  const duplicate = await query(`SELECT user_id FROM users WHERE phone=? AND user_id<>? LIMIT 1`, [phone, req.user.userId])
  if (duplicate.length) return res.status(409).json({ message: 'That contact number is already linked to another campus account.' })
  await query(`UPDATE users SET phone=? WHERE user_id=?`, [phone, req.user.userId])
  await query(`INSERT INTO notifications (user_id,title,message,notification_type) VALUES (?,?,?,'SECURITY')`, [req.user.userId, 'Contact number updated', 'Your ParkWise contact number was changed after current-password confirmation.'])
  const updated = await getUserById(req.user.userId)
  res.json({ user: publicUser(updated), message: 'Contact number updated successfully.' })
}))

router.post('/change-password', authenticate, asyncRoute(async (req, res) => {
  const currentPassword = String(req.body?.currentPassword || '')
  const newPassword = String(req.body?.newPassword || '')
  if (newPassword.length < 10) return res.status(400).json({ message: 'Use a password with at least 10 characters.' })
  const user = await getUserById(req.user.userId)
  if (!await bcrypt.compare(currentPassword, user.passwordHash)) return res.status(400).json({ message: 'Your current password is incorrect.' })
  await query(`UPDATE users SET password_hash=?,must_change_password=0 WHERE user_id=?`, [await bcrypt.hash(newPassword, 12), req.user.userId])
  res.json({ message: 'Password changed successfully.' })
}))

export default router
