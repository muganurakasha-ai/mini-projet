import { Router } from 'express'
import crypto from 'node:crypto'
import { query, withTransaction } from '../db.js'
import { requireCustomer } from '../middleware/auth.js'
import { evaluateWithPython } from '../services/engine.js'
import { randomToken } from '../services/security.js'
import * as mysqlRepo from '../services/mysqlRepository.js'
import { getCustomerWindowStatus, getWindowConflictStatus } from '../services/slotAvailability.js'

const router = Router()
router.use(requireCustomer)
const asyncRoute = fn => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next)
const toMysql = value => new Date(value).toISOString().slice(0, 19).replace('T', ' ')
const jsonArray = value => Array.isArray(value) ? value : (typeof value === 'string' ? JSON.parse(value || '[]') : [])

async function appendAudit(connection, actorUserId, actionType, entityType, entityId, details = {}, verdict = 'SUCCESS') {
  const [last] = await connection.execute(`SELECT event_hash AS eventHash FROM audit_logs ORDER BY audit_id DESC LIMIT 1 FOR UPDATE`)
  const previousHash = last[0]?.eventHash || 'GENESIS'
  const createdAt = toMysql(new Date())
  const eventHash = crypto.createHash('sha256').update(`${previousHash}|${createdAt}|${actionType}|${entityType}|${entityId || ''}|${verdict}|${JSON.stringify(details)}`).digest('hex')
  await connection.execute(`INSERT INTO audit_logs (actor_user_id,action_type,entity_type,entity_id,verdict,ip_address,details,previous_hash,event_hash,created_at) VALUES (?,?,?,?,?,?,?,?,?,?)`, [actorUserId, actionType, entityType, String(entityId || ''), verdict, '127.0.0.1', JSON.stringify(details), previousHash, eventHash, createdAt])
}

async function notify(connection, userId, title, message, type = 'SYSTEM') {
  await connection.execute(`INSERT INTO notifications (user_id,title,message,notification_type) VALUES (?,?,?,?)`, [userId, title, message, type])
}

router.get('/dashboard', asyncRoute(async (req, res) => {
  const [statsRows, reservations, vehicleRows, notifications] = await Promise.all([
    query(`SELECT
      (SELECT COUNT(*) FROM reservations WHERE user_id=? AND status IN ('RESERVED','OCCUPIED','EXIT_DECLARED')) AS activeReservations,
      (SELECT COUNT(*) FROM reservations WHERE user_id=? AND DATE(start_time)=UTC_DATE()) AS todayReservations,
      (SELECT COUNT(*) FROM vehicles WHERE user_id=? AND permit_status='ACTIVE') AS activeVehicles,
      (SELECT COUNT(*) FROM violations WHERE user_id=? AND payment_status='UNPAID') AS unpaidViolations`, [req.user.userId, req.user.userId, req.user.userId, req.user.userId]),
    query(`SELECT r.reservation_id AS reservationId,r.reservation_code AS reservationCode,r.start_time AS startTime,r.end_time AS endTime,r.status,s.slot_number AS slotNumber,z.zone_name AS zoneName,v.registration_number AS registrationNumber FROM reservations r JOIN parking_slots s ON s.slot_id=r.slot_id JOIN parking_zones z ON z.zone_id=s.zone_id JOIN vehicles v ON v.vehicle_id=r.vehicle_id WHERE r.user_id=? AND r.start_time >= DATE_SUB(UTC_TIMESTAMP(), INTERVAL 2 DAY) ORDER BY r.created_at DESC LIMIT 8`, [req.user.userId]),
    query(`SELECT COUNT(*) AS total FROM vehicles WHERE user_id=?`, [req.user.userId]),
    query(`SELECT notification_id AS notificationId,title,message,notification_type AS type,is_read AS isRead,created_at AS createdAt FROM notifications WHERE user_id=? ORDER BY created_at DESC LIMIT 6`, [req.user.userId]),
  ])
  const current = reservations.find(row => ['RESERVED','OCCUPIED','EXIT_DECLARED'].includes(row.status)) || null
  res.json({ stats: statsRows[0], currentReservation: current, recentReservations: reservations, totalVehicles: Number(vehicleRows[0]?.total || 0), notifications })
}))

router.get('/zones', asyncRoute(async (req, res) => {
  const rows = await query(`SELECT zone_id AS zoneId,zone_code AS zoneCode,zone_name AS zoneName,description,allowed_roles AS allowedRoles,zone_type AS zoneType,total_capacity AS totalCapacity,is_active AS isActive FROM parking_zones WHERE is_active=1 ORDER BY zone_name`)
  res.json(rows.map(row => ({ ...row, allowedRoles: jsonArray(row.allowedRoles), isActive: Boolean(row.isActive) })))
}))

router.get('/slots', asyncRoute(async (req, res) => {
  const startRaw = String(req.query.startTime || '').trim()
  const endRaw = String(req.query.endTime || '').trim()
  if (Boolean(startRaw) !== Boolean(endRaw)) return res.status(400).json({ message: 'Provide both startTime and endTime to check a reservation window.' })
  const zones = await mysqlRepo.listZones()
  const allowedZoneIds = new Set(zones.filter(zone => zone.isActive && (!zone.allowedRoles.length || zone.allowedRoles.includes(req.user.role))).map(zone => Number(zone.zoneId)))
  // Return every compatible bay so the customer can see Reserved/Occupied bays in the visual grid.
  // The requested time-window conflict is represented by windowStatus, not by removing the bay.
  const slots = await mysqlRepo.listSlots({ zoneId: req.query.zoneId })
  let candidates = slots.filter(slot =>
    allowedZoneIds.has(Number(slot.zoneId)) &&
    (!slot.reservedForRole || slot.reservedForRole === req.user.role) &&
    (!slot.isAccessible || req.user.accessibilityApproved) &&
    (!req.query.vehicleType || slot.vehicleType === 'ANY' || slot.vehicleType === req.query.vehicleType)
  )
  const blockedStatuses = new Map()
  if (startRaw && endRaw) {
    const start = new Date(startRaw)
    const end = new Date(endRaw)
    if (!Number.isFinite(start.getTime()) || !Number.isFinite(end.getTime()) || end <= start) return res.status(400).json({ message: 'The selected reservation time window is invalid.' })
    const reservable = candidates.filter(slot => slot.operationalStatus === 'AVAILABLE')
    if (reservable.length) {
      const policyRows = await query(`SELECT rule_key AS ruleKey,rule_value AS ruleValue FROM rule_configs WHERE rule_key IN ('EXIT_GRACE_MINUTES','CLEARANCE_BUFFER_MINUTES')`)
      const policy = Object.fromEntries(policyRows.map(row => [row.ruleKey, Number(row.ruleValue)]))
      const buffer = Math.max(0, Math.floor((policy.EXIT_GRACE_MINUTES || 0) + (policy.CLEARANCE_BUFFER_MINUTES || 0)))
      const ids = reservable.map(slot => Number(slot.slotId))
      const placeholders = ids.map(() => '?').join(',')
      const conflicts = await query(`SELECT slot_id AS slotId,status FROM reservations WHERE slot_id IN (${placeholders}) AND status IN ('RESERVED','OCCUPIED','EXIT_DECLARED') AND start_time < DATE_ADD(?, INTERVAL ${buffer} MINUTE) AND DATE_ADD(end_time, INTERVAL ${buffer} MINUTE) > ?`, [...ids, toMysql(end), toMysql(start)])
      const conflictsBySlot = new Map()
      for (const conflict of conflicts) {
        const slotId = Number(conflict.slotId)
        if (!conflictsBySlot.has(slotId)) conflictsBySlot.set(slotId, [])
        conflictsBySlot.get(slotId).push(conflict)
      }
      for (const [slotId, rows] of conflictsBySlot) {
        const status = getWindowConflictStatus(rows)
        if (status) blockedStatuses.set(slotId, status)
      }
    }
  }
  candidates = candidates.map(slot => ({
    ...slot,
    windowStatus: getCustomerWindowStatus(
      slot,
      Boolean(startRaw),
      blockedStatuses.get(Number(slot.slotId)) || null,
    ),
  }))
  res.json(candidates)
}))


router.get('/priority-pass', asyncRoute(async (req, res) => {
  const rows = await query(`SELECT a.assignment_id AS assignmentId,a.access_code AS accessCode,a.qr_token AS qrToken,a.valid_from AS validFrom,a.valid_until AS validUntil,s.slot_number AS slotNumber,z.zone_name AS zoneName,v.registration_number AS registrationNumber,v.make_model AS makeModel,u.role FROM priority_vehicle_assignments a JOIN vehicles v ON v.vehicle_id=a.vehicle_id JOIN parking_slots s ON s.slot_id=a.slot_id JOIN parking_zones z ON z.zone_id=s.zone_id JOIN users u ON u.user_id=a.user_id WHERE a.user_id=? AND a.is_active=1 AND (a.valid_until IS NULL OR a.valid_until>=UTC_DATE()) ORDER BY a.created_at DESC LIMIT 1`, [req.user.userId])
  if (!rows[0]) return res.json(null)
  res.json(rows[0])
}))

router.get('/vehicles', asyncRoute(async (req, res) => {
  const rows = await query(`SELECT vehicle_id AS vehicleId,registration_number AS registrationNumber,vehicle_type AS vehicleType,make_model AS makeModel,colour,permit_status AS permitStatus,permit_valid_until AS permitValidUntil,is_primary AS isPrimary,created_at AS createdAt FROM vehicles WHERE user_id=? ORDER BY is_primary DESC,created_at DESC`, [req.user.userId])
  res.json(rows.map(row => ({ ...row, isPrimary: Boolean(row.isPrimary) })))
}))

router.post('/vehicles', asyncRoute(async (req, res) => {
  const registration = String(req.body?.registrationNumber || '').trim().toUpperCase().replace(/\s+/g, '')
  const vehicleType = String(req.body?.vehicleType || '').toUpperCase()
  const makeModel = String(req.body?.makeModel || '').trim()
  const colour = String(req.body?.colour || '').trim() || null
  if (!/^[A-Z0-9-]{6,15}$/.test(registration) || !makeModel || !['TWO_WHEELER','FOUR_WHEELER'].includes(vehicleType)) return res.status(400).json({ message: 'Enter a valid registration number, vehicle type and model.' })
  try {
    const result = await withTransaction(async connection => {
      await connection.execute(`SELECT user_id FROM users WHERE user_id=? FOR UPDATE`, [req.user.userId])
      const [countRows] = await connection.execute(`SELECT COUNT(*) AS total FROM vehicles WHERE user_id=?`, [req.user.userId])
      if (Number(countRows[0]?.total || 0) >= 3) throw Object.assign(new Error('You can register a maximum of 3 vehicles.'), { status: 409 })
      const [insert] = await connection.execute(`INSERT INTO vehicles (user_id,registration_number,vehicle_type,make_model,colour,permit_status,permit_valid_until,is_primary) VALUES (?,?,?,?,?,'PENDING',NULL,0)`, [req.user.userId, registration, vehicleType, makeModel, colour])
      await connection.execute(`INSERT INTO notifications (user_id,title,message,notification_type) VALUES (?,?,?,'ACCESS')`, [req.user.userId, 'Vehicle submitted for approval', `${registration} has been added. Campus administration will review this vehicle.`])
      await connection.execute(`INSERT INTO notifications (user_id,title,message,notification_type) SELECT user_id,?,?, 'ACCESS' FROM users WHERE role='ADMIN' AND account_status='ACTIVE'`, ['Vehicle approval required', `${registration} was submitted by ${req.user.fullName}.`])
      return { insertId: insert.insertId }
    })
    res.status(201).json({ vehicleId: result.insertId, registrationNumber: registration, vehicleType, makeModel, permitStatus: 'PENDING' })
  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY') return res.status(409).json({ message: 'That registration number is already registered.' })
    throw error
  }
}))

router.get('/reservations', asyncRoute(async (req, res) => {
  const rows = await query(`SELECT r.reservation_id AS reservationId,r.reservation_code AS reservationCode,r.vehicle_id AS vehicleId,v.registration_number AS registrationNumber,v.make_model AS vehicleName,r.slot_id AS slotId,s.slot_number AS slotNumber,z.zone_name AS zoneName,r.start_time AS startTime,r.end_time AS endTime,r.status,r.checkin_time AS checkinTime,r.exit_declared_at AS exitDeclaredAt,r.checkout_time AS checkoutTime,r.created_at AS createdAt,r.qr_token AS qrToken FROM reservations r JOIN vehicles v ON v.vehicle_id=r.vehicle_id JOIN parking_slots s ON s.slot_id=r.slot_id JOIN parking_zones z ON z.zone_id=s.zone_id WHERE r.user_id=? ORDER BY r.created_at DESC LIMIT 100`, [req.user.userId])
  res.json(rows)
}))

router.post('/reservations/eligibility', asyncRoute(async (req, res) => {
  const input = { ...req.body, userId: req.user.userId }
  const payload = await mysqlRepo.getEligibilityContext(input)
  res.json(await evaluateWithPython(payload))
}))

router.post('/reservations', asyncRoute(async (req, res) => {
  const input = { ...req.body, userId: req.user.userId }
  if (!input.vehicleId || !input.slotId || !input.startTime || !input.endTime) return res.status(400).json({ message: 'Select an approved vehicle, a parking bay and a reservation time window.' })
  const start = new Date(input.startTime)
  const end = new Date(input.endTime)
  if (!Number.isFinite(start.getTime()) || !Number.isFinite(end.getTime())) return res.status(400).json({ message: 'Enter a valid start and end date and time.' })
  const durationHours = (end.getTime() - start.getTime()) / 3600000
  if (durationHours < 1) return res.status(400).json({ message: 'The booking duration must be at least one hour.' })
  if (end <= start) return res.status(400).json({ message: 'End time must be after start time.' })
  const payload = await mysqlRepo.getEligibilityContext(input)
  const evaluation = await evaluateWithPython(payload)
  const qrToken = randomToken()
  const reservationCode = `PW-${String(new Date().getFullYear()).slice(-2)}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`
  if (!evaluation.eligible) {
    await query(`INSERT INTO reservation_rule_evaluations (reservation_id,user_id,request_payload,rule_results,eligible,decision_summary) VALUES (NULL,?,?,?,?,?)`, [req.user.userId, JSON.stringify({ vehicleId: input.vehicleId, slotId: input.slotId, startTime: input.startTime, endTime: input.endTime }), JSON.stringify(evaluation), 0, evaluation.summary || 'Reservation blocked by eligibility rules'])
    return res.status(422).json({ message: evaluation.summary || 'The reservation did not pass eligibility checks.', evaluation })
  }
  if (durationHours > 24) return res.status(400).json({ message: 'A reservation cannot exceed 24 hours in one booking.' })
  const created = await withTransaction(async connection => {
    const [accountRows] = await connection.execute(`SELECT role,account_status AS accountStatus,accessibility_approved AS accessibilityApproved FROM users WHERE user_id=? FOR UPDATE`, [req.user.userId])
    if (!accountRows[0] || accountRows[0].accountStatus !== 'ACTIVE') throw Object.assign(new Error('Your campus account is no longer active. Contact the administrator.'), { status: 403 })
    // Re-check the daily quota while holding the user row lock. The Python
    // evaluation is intentionally informative, but it is outside this SQL
    // transaction and cannot enforce a concurrent-request limit by itself.
    const dailyRuleKey = ({ STUDENT: 'MAX_DAILY_STUDENT_BOOKINGS', FACULTY: 'MAX_DAILY_FACULTY_BOOKINGS', PRINCIPAL: 'MAX_DAILY_PRINCIPAL_BOOKINGS', VISITOR: 'MAX_DAILY_VISITOR_BOOKINGS' })[accountRows[0].role]
    if (dailyRuleKey) {
      const [quotaRows] = await connection.execute(`SELECT rule_key AS ruleKey,rule_value AS ruleValue FROM rule_configs WHERE rule_key IN ('ENABLE_DAILY_QUOTA',?)`, [dailyRuleKey])
      const quotaPolicy = Object.fromEntries(quotaRows.map(row => [row.ruleKey, String(row.ruleValue).toLowerCase()]))
      const quotaEnabled = ['true', '1', 'yes', 'on'].includes(quotaPolicy.ENABLE_DAILY_QUOTA ?? 'true')
      const quota = Number(quotaPolicy[dailyRuleKey] ?? 0)
      if (quotaEnabled && Number.isFinite(quota) && quota > 0) {
        const [countRows] = await connection.execute(`SELECT COUNT(*) AS total FROM reservations WHERE user_id=? AND DATE(start_time)=DATE(?) AND status NOT IN ('CANCELLED','CANCELLED_NO_SHOW','EXPIRED')`, [req.user.userId, toMysql(start)])
        if (Number(countRows[0]?.total || 0) >= quota) throw Object.assign(new Error(`Your ${accountRows[0].role.toLowerCase()} account has reached its daily reservation limit of ${quota}.`), { status: 409, code: 'DAILY_RESERVATION_LIMIT' })
      }
    }
    const [slotRows] = await connection.execute(`SELECT s.slot_id AS slotId,s.operational_status AS operationalStatus,s.vehicle_type AS slotVehicleType,s.reserved_for_role AS reservedForRole,s.is_accessible AS isAccessible,z.is_active AS zoneActive,z.allowed_roles AS allowedRoles FROM parking_slots s JOIN parking_zones z ON z.zone_id=s.zone_id WHERE s.slot_id=? FOR UPDATE`, [input.slotId])
    if (!slotRows[0]) throw Object.assign(new Error('The selected parking bay no longer exists.'), { status: 404 })
    if (slotRows[0].operationalStatus !== 'AVAILABLE' || !Number(slotRows[0].zoneActive)) throw Object.assign(new Error('The selected bay is not available for reservation.'), { status: 409 })
    const permittedRoles = jsonArray(slotRows[0].allowedRoles)
    if (slotRows[0].reservedForRole && slotRows[0].reservedForRole !== accountRows[0].role) throw Object.assign(new Error('This bay is allocated to a different campus category.'), { status: 403 })
    if (slotRows[0].reservedForRole && slotRows[0].reservedForRole !== accountRows[0].role) throw Object.assign(new Error('This bay is allocated to another campus category.'), { status: 403 })
    if (permittedRoles.length && !permittedRoles.includes(accountRows[0].role)) throw Object.assign(new Error('Your account category is not allowed to reserve this parking zone.'), { status: 403 })
    if (Number(slotRows[0].isAccessible) && !Number(accountRows[0].accessibilityApproved)) throw Object.assign(new Error('This accessible bay requires an approved accessibility entitlement.'), { status: 403 })
    const [priorityRows] = await connection.execute(`SELECT assignment_id FROM priority_vehicle_assignments WHERE slot_id=? AND is_active=1 AND (valid_until IS NULL OR valid_until>=UTC_DATE()) LIMIT 1`, [input.slotId])
    if (priorityRows.length) throw Object.assign(new Error('This bay is assigned to a priority vehicle and cannot be booked.'), { status: 409 })
    const [bufferRows] = await connection.execute(`SELECT rule_key AS ruleKey,rule_value AS ruleValue FROM rule_configs WHERE rule_key IN ('EXIT_GRACE_MINUTES','CLEARANCE_BUFFER_MINUTES')`)
    const bufferPolicy = Object.fromEntries(bufferRows.map(row => [row.ruleKey, Number(row.ruleValue)]))
    const handoverMinutes = Math.max(0, Math.floor((bufferPolicy.EXIT_GRACE_MINUTES || 0) + (bufferPolicy.CLEARANCE_BUFFER_MINUTES || 0)))
    const [conflicts] = await connection.execute(`SELECT reservation_id FROM reservations WHERE slot_id=? AND status IN ('RESERVED','OCCUPIED','EXIT_DECLARED') AND start_time < DATE_ADD(?,INTERVAL ${handoverMinutes} MINUTE) AND DATE_ADD(end_time,INTERVAL ${handoverMinutes} MINUTE) > ? FOR UPDATE`, [input.slotId, toMysql(end), toMysql(start)])
    if (conflicts.length) throw Object.assign(new Error('That bay overlaps another reservation or its handover buffer. Choose another time.'), { status: 409 })
    const [vehicleRows] = await connection.execute(`SELECT vehicle_id AS vehicleId,vehicle_type AS vehicleType,permit_valid_until AS permitValidUntil FROM vehicles WHERE vehicle_id=? AND user_id=? AND permit_status='ACTIVE' AND (permit_valid_until IS NULL OR permit_valid_until>=UTC_DATE()) FOR UPDATE`, [input.vehicleId, req.user.userId])
    if (!vehicleRows.length) throw Object.assign(new Error('Only your currently approved vehicles can be used for a reservation.'), { status: 403 })
    if (slotRows[0].slotVehicleType !== 'ANY' && slotRows[0].slotVehicleType !== vehicleRows[0].vehicleType) throw Object.assign(new Error('That bay is not configured for the selected vehicle type.'), { status: 409 })
    const status = 'RESERVED'
    const [insert] = await connection.execute(`INSERT INTO reservations (reservation_code,user_id,vehicle_id,slot_id,start_time,end_time,status,qr_token) VALUES (?,?,?,?,?,?,?,?)`, [reservationCode, req.user.userId, input.vehicleId, input.slotId, toMysql(start), toMysql(end), status, qrToken])
    await connection.execute(`INSERT INTO reservation_rule_evaluations (reservation_id,user_id,request_payload,rule_results,eligible,decision_summary) VALUES (?,?,?,?,1,?)`, [insert.insertId, req.user.userId, JSON.stringify({ vehicleId: input.vehicleId, slotId: input.slotId, startTime: input.startTime, endTime: input.endTime }), JSON.stringify(evaluation), evaluation.summary || 'All required rules passed'])
    await notify(connection, req.user.userId, 'Reservation confirmed', `${reservationCode} is confirmed. Your digital parking pass is ready.`, 'BOOKING')
    await connection.execute(`INSERT INTO notifications (user_id,title,message,notification_type) SELECT user_id,?,?, 'BOOKING' FROM users WHERE role='ADMIN' AND account_status='ACTIVE'`, ['New reservation recorded', `${req.user.fullName} created ${reservationCode} for bay ${input.slotId}.`])
    await appendAudit(connection, req.user.userId, 'RESERVATION_CREATED', 'RESERVATION', reservationCode, { slotId: input.slotId, status, freeParking: true, ruleEvaluationId: null })
    return { reservationId: Number(insert.insertId), reservationCode, slotId: Number(input.slotId), vehicleId: Number(input.vehicleId), startTime: input.startTime, endTime: input.endTime, status, qrToken, evaluation }
  })
  res.status(201).json(created)
}))

router.get('/reservations/:id/pass', asyncRoute(async (req, res) => {
  const rows = await query(`SELECT reservation_id AS reservationId,reservation_code AS reservationCode,qr_token AS qrToken,status FROM reservations WHERE reservation_id=? AND user_id=? LIMIT 1`, [req.params.id, req.user.userId])
  if (!rows[0]) return res.status(404).json({ message: 'Parking pass not found.' })
  if (!rows[0].qrToken || !['RESERVED','OCCUPIED','EXIT_DECLARED'].includes(rows[0].status)) return res.status(409).json({ message: 'A valid pass is not available for this reservation.' })
  res.json(rows[0])
}))

router.post('/reservations/:id/declare-exit', asyncRoute(async (req, res) => {
  const updated = await withTransaction(async connection => {
    const [rows] = await connection.execute(`SELECT reservation_id AS reservationId,reservation_code AS reservationCode,status,end_time AS endTime FROM reservations WHERE reservation_id=? AND user_id=? FOR UPDATE`, [req.params.id, req.user.userId])
    const row = rows[0]
    if (!row) throw Object.assign(new Error('Reservation not found.'), { status: 404 })
    if (row.status === 'EXIT_DECLARED') return { ...row, alreadyDeclared: true }
    if (row.status !== 'OCCUPIED') throw Object.assign(new Error('Only an active reservation can receive an exit declaration.'), { status: 409 })
    await connection.execute(`UPDATE reservations SET status='EXIT_DECLARED',exit_declared_at=UTC_TIMESTAMP() WHERE reservation_id=?`, [req.params.id])
    await notify(connection, req.user.userId, 'Exit declaration recorded', `Your exit declaration for ${row.reservationCode} is recorded. The bay remains blocked until the scheduled end and clearance buffer; this declaration does not physically verify vehicle movement.`, 'REMINDER')
    await appendAudit(connection, req.user.userId, 'EXIT_DECLARED', 'RESERVATION', row.reservationCode, { reservationId: req.params.id, releasePolicy: 'TIME_WINDOW_AND_CLEARANCE_BUFFER' })
    await connection.execute(`INSERT INTO gate_events (reservation_id,actor_user_id,event_type,scanned_value,result,notes) VALUES (?,?,'EXIT_DECLARED',?,'RECORDED','Customer declared exit; logical bay release remains time-controlled')`, [req.params.id, req.user.userId, row.reservationCode])
    return { ...row, status: 'EXIT_DECLARED', exitDeclaredAt: new Date().toISOString(), releasePolicy: 'TIME_WINDOW_AND_CLEARANCE_BUFFER' }
  })
  res.json(updated)
}))

router.get('/notifications', asyncRoute(async (req, res) => {
  res.json(await query(`SELECT notification_id AS notificationId,title,message,notification_type AS type,is_read AS isRead,created_at AS createdAt FROM notifications WHERE user_id=? ORDER BY created_at DESC LIMIT 100`, [req.user.userId]))
}))
router.put('/notifications/:id/read', asyncRoute(async (req, res) => {
  const result = await query(`UPDATE notifications SET is_read=1 WHERE notification_id=? AND user_id=?`, [req.params.id, req.user.userId])
  if (!result.affectedRows) return res.status(404).json({ message: 'Notification not found.' })
  res.json({ updated: true })
}))
router.put('/notifications/read-all', asyncRoute(async (req, res) => {
  await query(`UPDATE notifications SET is_read=1 WHERE user_id=? AND is_read=0`, [req.user.userId])
  res.json({ updated: true })
}))

export default router
