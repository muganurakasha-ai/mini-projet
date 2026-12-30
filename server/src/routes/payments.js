import { Router } from 'express'
import crypto from 'node:crypto'
import { query, withTransaction } from '../db.js'
import { requireCustomer } from '../middleware/auth.js'

const router = Router()
router.use(requireCustomer)
const asyncRoute = fn => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next)

router.get('/config', (req, res) => res.json({ enabled: Boolean(process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET), keyId: process.env.RAZORPAY_KEY_ID || null }))

router.post('/orders', asyncRoute(async (req, res) => {
  const reservationId = Number(req.body?.reservationId)
  if (!Number.isInteger(reservationId) || reservationId < 1) return res.status(400).json({ message: 'A valid reservation is required.' })
  if (!process.env.RAZORPAY_KEY_ID || !process.env.RAZORPAY_KEY_SECRET) return res.status(503).json({ message: 'Online payments are not configured by campus administration.' })
  const rows = await query(`SELECT reservation_id AS reservationId,reservation_code AS reservationCode,total_amount AS totalAmount,status FROM reservations WHERE reservation_id=? AND user_id=? LIMIT 1`, [reservationId, req.user.userId])
  const reservation = rows[0]
  if (!reservation) return res.status(404).json({ message: 'Reservation not found.' })
  if (reservation.status !== 'PENDING_PAYMENT' || Number(reservation.totalAmount) <= 0) return res.status(409).json({ message: 'This reservation does not require a payment.' })
  const receipt = String(reservation.reservationCode).slice(0, 40)
  const payload = { amount: Math.round(Number(reservation.totalAmount) * 100), currency: 'INR', receipt, notes: { reservationId: String(reservationId), userId: String(req.user.userId), system: 'ParkWise CPSRR' } }
  const credentials = Buffer.from(`${process.env.RAZORPAY_KEY_ID}:${process.env.RAZORPAY_KEY_SECRET}`).toString('base64')
  const response = await fetch('https://api.razorpay.com/v1/orders', { method: 'POST', headers: { Authorization: `Basic ${credentials}`, 'Content-Type': 'application/json' }, body: JSON.stringify(payload), signal: AbortSignal.timeout(15000) })
  const order = await response.json().catch(() => ({}))
  if (!response.ok) throw Object.assign(new Error(order.error?.description || 'Razorpay could not create a payment order.'), { status: 502 })
  await query(`INSERT INTO payment_records (reservation_id,user_id,provider,provider_order_id,amount,currency,payment_status) VALUES (?,?, 'RAZORPAY',?,?, 'INR','CREATED') ON DUPLICATE KEY UPDATE provider_order_id=VALUES(provider_order_id),payment_status='CREATED'`, [reservationId, req.user.userId, order.id, reservation.totalAmount])
  res.json({ orderId: order.id, amount: order.amount, currency: order.currency, keyId: process.env.RAZORPAY_KEY_ID, reservationCode: reservation.reservationCode, customer: { name: req.user.fullName, email: req.user.email, contact: req.user.phone } })
}))

router.post('/verify', asyncRoute(async (req, res) => {
  const orderId = String(req.body?.razorpay_order_id || '')
  const paymentId = String(req.body?.razorpay_payment_id || '')
  const signature = String(req.body?.razorpay_signature || '')
  if (!orderId || !paymentId || !signature) return res.status(400).json({ message: 'Payment verification details are incomplete.' })
  const expected = crypto.createHmac('sha256', process.env.RAZORPAY_KEY_SECRET || '').update(`${orderId}|${paymentId}`).digest('hex')
  const valid = expected.length === signature.length && crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(signature))
  if (!valid) return res.status(400).json({ message: 'The payment signature could not be verified.' })
  const result = await withTransaction(async connection => {
    const [paymentRows] = await connection.execute(`SELECT payment_id AS paymentId,reservation_id AS reservationId,amount,payment_status AS paymentStatus FROM payment_records WHERE provider_order_id=? AND user_id=? FOR UPDATE`, [orderId, req.user.userId])
    const payment = paymentRows[0]
    if (!payment) throw Object.assign(new Error('The payment order does not belong to this account.'), { status: 404 })
    if (payment.paymentStatus === 'CAPTURED') {
      const [existing] = await connection.execute(`SELECT reservation_code AS reservationCode,qr_token AS qrToken FROM reservations WHERE reservation_id=?`, [payment.reservationId])
      return { alreadyCaptured: true, ...existing[0] }
    }
    await connection.execute(`UPDATE payment_records SET provider_payment_id=?,payment_status='CAPTURED',signature_verified=1 WHERE payment_id=?`, [paymentId, payment.paymentId])
    const [reservationRows] = await connection.execute(`SELECT reservation_code AS reservationCode,qr_token AS qrToken,status FROM reservations WHERE reservation_id=? AND user_id=? FOR UPDATE`, [payment.reservationId, req.user.userId])
    if (!reservationRows[0] || reservationRows[0].status !== 'PENDING_PAYMENT') throw Object.assign(new Error('The reservation is no longer awaiting payment.'), { status: 409 })
    await connection.execute(`UPDATE reservations SET status='RESERVED' WHERE reservation_id=?`, [payment.reservationId])
    await connection.execute(`INSERT INTO notifications (user_id,title,message,notification_type) VALUES (?,?,?,'PAYMENT')`, [req.user.userId, 'Payment successful', `Payment for ${reservationRows[0].reservationCode} was verified. Your parking pass is ready.`])
    return { reservationId: payment.reservationId, reservationCode: reservationRows[0].reservationCode, qrToken: reservationRows[0].qrToken, status: 'RESERVED', amount: payment.amount }
  })
  res.json({ verified: true, ...result })
}))

export default router
