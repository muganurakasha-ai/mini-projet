import jwt from 'jsonwebtoken'
import { query } from '../db.js'

const jwtSecret = () => {
  const secret = process.env.JWT_SECRET || ''
  if (secret.length < 32) throw Object.assign(new Error('JWT_SECRET must contain at least 32 characters.'), { status: 500 })
  return secret
}

export function signSession(user) {
  return jwt.sign({ sub: String(user.userId), role: user.role }, jwtSecret(), { expiresIn: process.env.JWT_EXPIRES_IN || '8h', issuer: 'parkwise-cpsrr' })
}

export function authenticate(req, res, next) {
  const header = req.headers.authorization || ''
  const token = header.startsWith('Bearer ') ? header.slice(7) : ''
  if (!token) return res.status(401).json({ message: 'Please sign in to continue.' })
  try {
    const payload = jwt.verify(token, jwtSecret(), { issuer: 'parkwise-cpsrr' })
    query(`SELECT user_id AS userId,username,institutional_id AS institutionalId,full_name AS fullName,email,phone,role,department,account_status AS accountStatus,accessibility_approved AS accessibilityApproved,must_change_password AS mustChangePassword FROM users WHERE user_id=? LIMIT 1`, [payload.sub])
      .then(rows => {
        const user = rows[0]
        if (!user || user.accountStatus !== 'ACTIVE') return res.status(401).json({ message: 'This account is not active. Contact campus administration.' })
        req.user = { ...user, accessibilityApproved: Boolean(user.accessibilityApproved), mustChangePassword: Boolean(user.mustChangePassword) }
        next()
      }).catch(next)
  } catch {
    return res.status(401).json({ message: 'Your session has expired. Please sign in again.' })
  }
}

export function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) return res.status(403).json({ message: 'You do not have permission to access this section.' })
    next()
  }
}

export const requireAdmin = [authenticate, requireRole('ADMIN')]
export const requireCustomer = [authenticate, (req, res, next) => {
  if (['ADMIN'].includes(req.user.role)) return res.status(403).json({ message: 'Administrator accounts cannot use customer services.' })
  next()
}]
