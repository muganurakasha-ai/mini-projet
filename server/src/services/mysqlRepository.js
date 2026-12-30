import crypto from 'node:crypto'
import { pool, query, withTransaction } from '../db.js'

const jsonArray = (value) => Array.isArray(value) ? value : (typeof value === 'string' ? JSON.parse(value || '[]') : [])
const toBool = (value) => Boolean(Number(value))
const isoUtc = (value) => {
  if (value == null) return value
  if (value instanceof Date) return value.toISOString()
  const text = String(value)
  return /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}(?:\.\d+)?$/.test(text) ? `${text.replace(' ', 'T')}Z` : text
}
const mysqlDateTimeUtc = (value = new Date()) => value.toISOString().slice(0, 19).replace('T', ' ')
const dbTimeEpoch = (value) => {
  if (value instanceof Date) return value.getTime()
  const text = String(value || '')
  return new Date(/(?:Z|[+-]\d\d:\d\d)$/i.test(text) ? text : `${text.replace(' ', 'T')}Z`).getTime()
}

export async function listUsers() {
  const rows = await query(`SELECT user_id AS userId, institutional_id AS institutionalId, full_name AS fullName, email, phone, role, department, account_status AS accountStatus, accessibility_approved AS accessibilityApproved FROM users ORDER BY full_name`)
  return rows.map(row => ({ ...row, accessibilityApproved: toBool(row.accessibilityApproved) }))
}
export async function listVehicles(filters = {}) {
  const page = Math.max(1, Number.parseInt(filters.page || '1', 10) || 1)
  const limit = Math.min(50, Math.max(5, Number.parseInt(filters.limit || '10', 10) || 10))
  const search = String(filters.search || '').trim()
  const where = search ? `WHERE v.registration_number LIKE ? OR u.full_name LIKE ? OR v.make_model LIKE ?` : ''
  const args = search ? [`%${search}%`, `%${search}%`, `%${search}%`] : []
  const rows = await query(`SELECT v.vehicle_id AS vehicleId, v.user_id AS userId, u.full_name AS ownerName, v.registration_number AS registrationNumber, v.vehicle_type AS vehicleType, v.make_model AS makeModel, v.colour, v.permit_status AS permitStatus, v.permit_valid_until AS permitValidUntil, v.is_primary AS isPrimary FROM vehicles v JOIN users u ON u.user_id=v.user_id ${where} ORDER BY CASE v.permit_status WHEN 'PENDING' THEN 0 ELSE 1 END,u.full_name LIMIT ? OFFSET ?`, [...args, limit, (page - 1) * limit])
  const [countRows] = await query(`SELECT COUNT(*) AS total FROM vehicles v JOIN users u ON u.user_id=v.user_id ${where}`, args)
  return { items: rows, page, limit, total: Number(countRows?.total || 0), hasMore: page * limit < Number(countRows?.total || 0) }
}
export async function listZones() {
  const rows = await query(`SELECT z.zone_id AS zoneId,z.zone_code AS zoneCode,z.zone_name AS zoneName,z.description,z.allowed_roles AS allowedRoles,z.zone_type AS zoneType,z.total_capacity AS totalCapacity,z.is_active AS isActive,COUNT(s.slot_id) AS slotCount FROM parking_zones z LEFT JOIN parking_slots s ON s.zone_id=z.zone_id AND s.is_archived=0 GROUP BY z.zone_id ORDER BY z.zone_id`)
  return rows.map(r => ({ ...r, allowedRoles: jsonArray(r.allowedRoles), isActive: toBool(r.isActive) }))
}
export async function listSlots(filters = {}) {
  const policyRows = await query(`SELECT rule_key AS ruleKey,rule_value AS ruleValue FROM rule_configs WHERE rule_key IN ('EXIT_GRACE_MINUTES','CLEARANCE_BUFFER_MINUTES')`)
  const policy = Object.fromEntries(policyRows.map(row => [row.ruleKey, Number(row.ruleValue)]))
  const liveBufferMinutes = Math.max(0, Math.floor((policy.EXIT_GRACE_MINUTES || 0) + (policy.CLEARANCE_BUFFER_MINUTES || 0)))
  const params = []
  let where = 's.is_archived=0'
  if (filters.zoneId) { where += ' AND z.zone_id=?'; params.push(filters.zoneId) }
  if (filters.status) { where += ' AND s.operational_status=?'; params.push(filters.status) }
  if (filters.search) { where += ' AND s.slot_number LIKE ?'; params.push(`%${filters.search}%`) }
  const rows = await query(`
    SELECT s.slot_id AS slotId,s.zone_id AS zoneId,z.zone_code AS zoneCode,z.zone_name AS zoneName,
      s.slot_number AS slotNumber,s.vehicle_type AS vehicleType,s.operational_status AS operationalStatus,
      s.is_accessible AS isAccessible,s.is_covered AS isCovered, s.reserved_for_role AS reservedForRole,
      EXISTS(SELECT 1 FROM priority_vehicle_assignments p WHERE p.slot_id=s.slot_id AND p.is_active=1 AND (p.valid_until IS NULL OR p.valid_until>=UTC_DATE())) AS hasPriorityAssignment,
      -- Gate check-in persists OCCUPIED on the reservation. The inventory derives bay status from that row.
      -- Do not require start_time <= now: valid early-arrival check-ins must show as occupied immediately.
      CASE WHEN EXISTS(SELECT 1 FROM reservations r WHERE r.slot_id=s.slot_id AND r.status IN ('OCCUPIED','EXIT_DECLARED') AND DATE_ADD(r.end_time,INTERVAL ${liveBufferMinutes} MINUTE)>UTC_TIMESTAMP()) THEN 'OCCUPIED'
           WHEN EXISTS(SELECT 1 FROM priority_vehicle_assignments p WHERE p.slot_id=s.slot_id AND p.is_active=1 AND (p.valid_until IS NULL OR p.valid_until>=UTC_DATE())) THEN 'PRIORITY_RESERVED'
           WHEN EXISTS(SELECT 1 FROM reservations r WHERE r.slot_id=s.slot_id AND r.status='RESERVED' AND r.start_time<=UTC_TIMESTAMP() AND DATE_ADD(r.end_time,INTERVAL ${liveBufferMinutes} MINUTE)>UTC_TIMESTAMP()) THEN 'RESERVED'
           ELSE s.operational_status END AS liveStatus,
      CASE WHEN EXISTS(SELECT 1 FROM reservations r WHERE r.slot_id=s.slot_id AND r.status IN ('OCCUPIED','EXIT_DECLARED') AND DATE_ADD(r.end_time,INTERVAL ${liveBufferMinutes} MINUTE)>UTC_TIMESTAMP()) THEN 'OCCUPIED'
           WHEN EXISTS(SELECT 1 FROM priority_vehicle_assignments p WHERE p.slot_id=s.slot_id AND p.is_active=1 AND (p.valid_until IS NULL OR p.valid_until>=UTC_DATE())) THEN 'PRIORITY_RESERVED'
           WHEN EXISTS(SELECT 1 FROM reservations r WHERE r.slot_id=s.slot_id AND r.status='RESERVED' AND DATE_ADD(r.end_time,INTERVAL ${liveBufferMinutes} MINUTE)>UTC_TIMESTAMP()) THEN 'RESERVED'
           ELSE s.operational_status END AS registerStatus
    FROM parking_slots s JOIN parking_zones z ON z.zone_id=s.zone_id WHERE ${where} ORDER BY z.zone_id,s.slot_number`, params)
  return rows.map(r => ({ ...r, liveStatus: r.liveStatus, registerStatus: r.registerStatus, hasPriorityAssignment: toBool(r.hasPriorityAssignment), isAccessible: toBool(r.isAccessible), isCovered: toBool(r.isCovered) }))
}
export async function listReservations(filters = {}) {
  const params = []
  let where = '1=1'
  if (filters.status && filters.status !== 'ALL') { where += ' AND r.status=?'; params.push(filters.status) }
  if (filters.search) { where += ' AND (r.reservation_code LIKE ? OR u.full_name LIKE ? OR v.registration_number LIKE ? OR s.slot_number LIKE ?)'; params.push(...Array(4).fill(`%${filters.search}%`)) }
  const rows = await query(`SELECT r.reservation_id AS reservationId,r.reservation_code AS reservationCode,r.user_id AS userId,u.full_name AS userName,u.role,
    r.vehicle_id AS vehicleId,v.registration_number AS registrationNumber,v.make_model AS vehicleName,
    r.slot_id AS slotId,s.slot_number AS slotNumber,z.zone_code AS zoneCode,z.zone_name AS zoneName,
    r.start_time AS startTime,r.end_time AS endTime,r.status,r.checkin_time AS checkinTime,r.checkout_time AS checkoutTime,r.created_at AS createdAt,r.qr_token AS qrToken
    FROM reservations r JOIN users u ON u.user_id=r.user_id JOIN vehicles v ON v.vehicle_id=r.vehicle_id
    JOIN parking_slots s ON s.slot_id=r.slot_id JOIN parking_zones z ON z.zone_id=s.zone_id WHERE ${where}
    ORDER BY r.created_at DESC LIMIT 250`, params)
  return rows.map(row => ({ ...row, startTime: isoUtc(row.startTime), endTime: isoUtc(row.endTime), checkinTime: isoUtc(row.checkinTime), checkoutTime: isoUtc(row.checkoutTime), createdAt: isoUtc(row.createdAt) }))
}
export async function listPendingGatePasses() {
  const policyRows = await query(`SELECT rule_key AS ruleKey,rule_value AS ruleValue FROM rule_configs WHERE rule_key='ARRIVAL_GRACE_MINUTES'`)
  const configuredGrace = Number(policyRows[0]?.ruleValue ?? 15)
  const arrivalGraceMinutes = Number.isFinite(configuredGrace) ? Math.max(0, Math.floor(configuredGrace)) : 15
  const [reservations, priorityPasses] = await Promise.all([
    query(`SELECT r.reservation_id AS reservationId,NULL AS assignmentId,r.reservation_code AS reservationCode,
      r.status,r.start_time AS startTime,r.end_time AS endTime,r.created_at AS createdAt,
      u.full_name AS userName,u.role,v.registration_number AS registrationNumber,v.make_model AS vehicleName,
      s.slot_number AS slotNumber,z.zone_code AS zoneCode,z.zone_name AS zoneName,'RESERVATION' AS recordType
      FROM reservations r
      JOIN users u ON u.user_id=r.user_id
      JOIN vehicles v ON v.vehicle_id=r.vehicle_id
      JOIN parking_slots s ON s.slot_id=r.slot_id
      JOIN parking_zones z ON z.zone_id=s.zone_id
      WHERE r.status='RESERVED' AND r.qr_token IS NOT NULL
        AND r.start_time >= DATE_SUB(UTC_TIMESTAMP(), INTERVAL ${arrivalGraceMinutes} MINUTE)
      ORDER BY r.start_time ASC,r.created_at DESC
      LIMIT 200`),
    query(`SELECT NULL AS reservationId,a.assignment_id AS assignmentId,a.access_code AS reservationCode,
      'PRIORITY_ACTIVE' AS status,a.valid_from AS startTime,a.valid_until AS endTime,a.created_at AS createdAt,
      u.full_name AS userName,u.role,v.registration_number AS registrationNumber,v.make_model AS vehicleName,
      s.slot_number AS slotNumber,z.zone_code AS zoneCode,z.zone_name AS zoneName,'PRIORITY' AS recordType
      FROM priority_vehicle_assignments a
      JOIN users u ON u.user_id=a.user_id
      JOIN vehicles v ON v.vehicle_id=a.vehicle_id
      JOIN parking_slots s ON s.slot_id=a.slot_id
      JOIN parking_zones z ON z.zone_id=s.zone_id
      WHERE a.is_active=1 AND a.qr_token IS NOT NULL
        AND a.valid_from<=UTC_TIMESTAMP() AND (a.valid_until IS NULL OR a.valid_until>=UTC_TIMESTAMP())
      ORDER BY a.created_at DESC
      LIMIT 100`),
  ])
  return [...reservations, ...priorityPasses]
    .map(row => ({ ...row, startTime: isoUtc(row.startTime), endTime: isoUtc(row.endTime), createdAt: isoUtc(row.createdAt) }))
    .sort((a, b) => dbTimeEpoch(a.startTime) - dbTimeEpoch(b.startTime))
}

export async function listRules() {
  return query(`SELECT rule_id AS ruleId,rule_key AS ruleKey,rule_name AS ruleName,description,rule_value AS ruleValue,data_type AS dataType,category,is_active AS isActive,updated_at AS updatedAt FROM rule_configs ORDER BY category,rule_id`)
}
export async function listViolations() {
  const rows = await query(`SELECT x.violation_id AS violationId,x.user_id AS userId,u.full_name AS userName,x.vehicle_id AS vehicleId,v.registration_number AS registrationNumber,x.reservation_id AS reservationId,x.violation_type AS violationType,x.fine_amount AS fineAmount,x.payment_status AS paymentStatus,x.description,x.receipt_number AS receiptNumber,x.assessed_at AS assessedAt,x.settled_at AS settledAt FROM violations x JOIN users u ON u.user_id=x.user_id LEFT JOIN vehicles v ON v.vehicle_id=x.vehicle_id ORDER BY x.assessed_at DESC`)
  return rows.map(row => ({ ...row, assessedAt: isoUtc(row.assessedAt), settledAt: isoUtc(row.settledAt) }))
}
export async function listAudit() {
  const rows = await query(`SELECT a.audit_id AS auditId,a.actor_user_id AS actorUserId,COALESCE(u.full_name,'System') AS actor,a.action_type AS actionType,a.entity_type AS entityType,a.entity_id AS entityId,a.verdict,a.ip_address AS ipAddress,a.details,a.previous_hash AS previousHash,a.event_hash AS eventHash,a.created_at AS createdAt FROM audit_logs a LEFT JOIN users u ON u.user_id=a.actor_user_id ORDER BY a.audit_id DESC LIMIT 250`)
  return rows.map(row => ({ ...row, createdAt: isoUtc(row.createdAt) }))
}
export async function getEligibilityContext(input) {
  const [users, vehicles, slots, fineRows, rules] = await Promise.all([
    query(`SELECT user_id AS userId,role,account_status AS accountStatus,accessibility_approved AS accessibilityApproved FROM users WHERE user_id=?`, [input.userId]),
    query(`SELECT vehicle_id AS vehicleId,user_id AS userId,vehicle_type AS vehicleType,permit_status AS permitStatus,permit_valid_until AS permitValidUntil FROM vehicles WHERE vehicle_id=?`, [input.vehicleId]),
    query(`SELECT s.slot_id AS slotId,s.vehicle_type AS vehicleType,s.reserved_for_role AS reservedForRole,s.operational_status AS operationalStatus,s.is_accessible AS isAccessible,z.zone_id AS zoneId,z.is_active AS zoneActive,z.allowed_roles AS allowedRoles,EXISTS(SELECT 1 FROM priority_vehicle_assignments p WHERE p.slot_id=s.slot_id AND p.is_active=1 AND (p.valid_until IS NULL OR p.valid_until>=UTC_DATE())) AS isPriorityReserved FROM parking_slots s JOIN parking_zones z ON z.zone_id=s.zone_id WHERE s.slot_id=? AND s.is_archived=0`, [input.slotId]),
    query(`SELECT COALESCE(SUM(fine_amount),0) AS unpaidFineTotal FROM violations WHERE user_id=? AND payment_status='UNPAID'`, [input.userId]),
    listRules(),
  ])
  if (!users[0] || !vehicles[0] || !slots[0]) throw Object.assign(new Error('User, vehicle, or parking bay was not found.'), { status: 404 })
  const start = new Date(input.startTime)
  const [existingReservations, dailyRows] = await Promise.all([
    query(`SELECT slot_id AS slotId,status,start_time AS startTime,end_time AS endTime FROM reservations WHERE status IN ('RESERVED','OCCUPIED','EXIT_DECLARED') AND slot_id=?`, [input.slotId]),
    query(`SELECT COUNT(*) AS count FROM reservations WHERE user_id=? AND DATE(start_time)=DATE(?) AND status NOT IN ('CANCELLED','CANCELLED_NO_SHOW')`, [input.userId, start]),
  ])
  const slot = slots[0]
  return {
    user: { ...users[0], accessibilityApproved: toBool(users[0].accessibilityApproved) }, vehicle: vehicles[0],
    zone: { zoneId: slot.zoneId, isActive: toBool(slot.zoneActive), allowedRoles: jsonArray(slot.allowedRoles) },
    slot: { slotId: slot.slotId, vehicleType: slot.vehicleType, reservedForRole: slot.reservedForRole, operationalStatus: toBool(slot.isPriorityReserved) ? 'PRIORITY_RESERVED' : slot.operationalStatus, isAccessible: toBool(slot.isAccessible) },
    reservation: { startTime: input.startTime, endTime: input.endTime },
    existingReservations, rules: Object.fromEntries(rules.filter(r => toBool(r.isActive)).map(r => [r.ruleKey, r.ruleValue])),
    unpaidFineTotal: Number(fineRows[0].unpaidFineTotal), dailyBookingCount: Number(dailyRows[0].count), now: new Date().toISOString(),
  }
}

async function appendAudit(connection, { actorUserId = null, actionType, entityType, entityId = null, verdict = 'INFO', details = {} }) {
  const [rows] = await connection.execute('SELECT event_hash AS eventHash FROM audit_logs ORDER BY audit_id DESC LIMIT 1 FOR UPDATE')
  const previousHash = rows[0]?.eventHash || 'GENESIS'
  const createdAt = new Date().toISOString().slice(0, 19) + 'Z'
  const eventHash = crypto.createHash('sha256').update(`${previousHash}|${createdAt}|${actionType}|${entityType}|${entityId ?? ''}|${verdict}|${JSON.stringify(details)}`).digest('hex')
  await connection.execute(`INSERT INTO audit_logs (actor_user_id,action_type,entity_type,entity_id,verdict,ip_address,details,previous_hash,event_hash,created_at) VALUES (?,?,?,?,?,?,?,?,?,?)`, [actorUserId, actionType, entityType, entityId === null ? null : String(entityId), verdict, '127.0.0.1', JSON.stringify(details), previousHash, eventHash, mysqlDateTimeUtc(new Date(createdAt))])
}

export async function cancelReservationMySQL(id, actorUserId, reason = 'Cancelled by administrator') {
  return withTransaction(async connection => {
    const [rows] = await connection.execute(`SELECT reservation_id AS reservationId,reservation_code AS reservationCode,status FROM reservations WHERE reservation_id=? FOR UPDATE`, [id])
    if (!rows[0]) throw Object.assign(new Error('Reservation was not found.'), { status: 404 })
    if (rows[0].status !== 'RESERVED') throw Object.assign(new Error('Only upcoming reservations can be cancelled.'), { status: 409 })
    await connection.execute(`UPDATE reservations SET status='CANCELLED',cancelled_at=UTC_TIMESTAMP(),cancellation_reason=? WHERE reservation_id=?`, [reason, id])
    await appendAudit(connection, { actorUserId, actionType: 'RESERVATION_CANCELLED', entityType: 'RESERVATION', entityId: rows[0].reservationCode, verdict: 'SUCCESS', details: { reason } })
    return { ...rows[0], status: 'CANCELLED' }
  })
}

export async function updateRuleMySQL(ruleKey, value, actorUserId = null) {
  return withTransaction(async connection => {
    const [rows] = await connection.execute(`SELECT rule_id AS ruleId,rule_value AS oldValue FROM rule_configs WHERE rule_key=? FOR UPDATE`, [ruleKey])
    if (!rows[0]) throw Object.assign(new Error('Rule was not found.'), { status: 404 })
    await connection.execute(`UPDATE rule_configs SET rule_value=?,updated_by=? WHERE rule_key=?`, [String(value), actorUserId, ruleKey])
    await appendAudit(connection, { actorUserId, actionType: 'RULE_UPDATED', entityType: 'RULE_CONFIG', entityId: ruleKey, verdict: 'SUCCESS', details: { from: rows[0].oldValue, to: String(value) } })
    return { ruleKey, oldValue: rows[0].oldValue, ruleValue: String(value) }
  })
}

export async function settleViolationMySQL(id, paymentStatus = 'PAID', actorUserId = null) {
  return withTransaction(async connection => {
    const [rows] = await connection.execute(`SELECT violation_id AS violationId,payment_status AS paymentStatus FROM violations WHERE violation_id=? FOR UPDATE`, [id])
    if (!rows[0]) throw Object.assign(new Error('Violation was not found.'), { status: 404 })
    await connection.execute(`UPDATE violations SET payment_status=?,settled_at=UTC_TIMESTAMP(),receipt_number=? WHERE violation_id=?`, [paymentStatus, `RCPT-${Date.now().toString().slice(-8)}`, id])
    await appendAudit(connection, { actorUserId, actionType: `VIOLATION_${paymentStatus}`, entityType: 'VIOLATION', entityId: id, verdict: 'SUCCESS', details: { from: rows[0].paymentStatus, to: paymentStatus } })
    return { violationId: Number(id), paymentStatus }
  })
}

export async function mysqlGateLookup(value) {
  const q = `%${value}%`
  const rows = await query(`SELECT r.reservation_id AS reservationId,r.reservation_code AS reservationCode,r.status,r.start_time AS startTime,r.end_time AS endTime,r.qr_token AS qrToken,u.full_name AS userName,u.role,v.registration_number AS registrationNumber,v.make_model AS vehicleName,s.slot_number AS slotNumber,z.zone_name AS zoneName,'RESERVATION' AS recordType FROM reservations r JOIN users u ON u.user_id=r.user_id JOIN vehicles v ON v.vehicle_id=r.vehicle_id JOIN parking_slots s ON s.slot_id=r.slot_id JOIN parking_zones z ON z.zone_id=s.zone_id WHERE r.reservation_code LIKE ? OR r.qr_token=? OR v.registration_number LIKE ? ORDER BY r.reservation_id DESC LIMIT 10`, [q, value, q])
  if (rows.length) return rows.map(row => ({ ...row, startTime: isoUtc(row.startTime), endTime: isoUtc(row.endTime) }))
  const priority = await query(`SELECT a.assignment_id AS assignmentId,a.access_code AS reservationCode,a.qr_token AS qrToken,'PRIORITY_ACTIVE' AS status,u.full_name AS userName,u.role,v.registration_number AS registrationNumber,v.make_model AS vehicleName,s.slot_number AS slotNumber,z.zone_name AS zoneName,'PRIORITY' AS recordType,a.valid_from AS startTime,a.valid_until AS endTime FROM priority_vehicle_assignments a JOIN users u ON u.user_id=a.user_id JOIN vehicles v ON v.vehicle_id=a.vehicle_id JOIN parking_slots s ON s.slot_id=a.slot_id JOIN parking_zones z ON z.zone_id=s.zone_id WHERE a.is_active=1 AND (a.valid_until IS NULL OR a.valid_until>=UTC_DATE()) AND (a.access_code LIKE ? OR a.qr_token=? OR v.registration_number LIKE ?) ORDER BY a.assignment_id DESC LIMIT 10`, [q, value, q])
  return priority.map(row => ({ ...row, startTime: isoUtc(row.startTime), endTime: isoUtc(row.endTime) }))
}

export async function mysqlCheckIn(reservationId, actorUserId = null) {
  return withTransaction(async connection => {
    const [rows] = await connection.execute(`SELECT reservation_id AS reservationId,reservation_code AS reservationCode,user_id AS userId,status,start_time AS startTime,end_time AS endTime FROM reservations WHERE reservation_id=? FOR UPDATE`, [reservationId])
    if (!rows[0]) throw Object.assign(new Error('Reservation not found.'), { status: 404 })
    const row = rows[0]
    if (row.status !== 'RESERVED') throw Object.assign(new Error(`Reservation is ${row.status.toLowerCase()} and cannot be checked in.`), { status: 409 })
    const [policy] = await connection.execute(`SELECT rule_key,rule_value FROM rule_configs WHERE rule_key IN ('EARLY_ARRIVAL_MINUTES','ARRIVAL_GRACE_MINUTES')`)
    const p = Object.fromEntries(policy.map(x => [x.rule_key, Number(x.rule_value)]))
    const now = Date.now(), start = dbTimeEpoch(row.startTime)
    if (now < start - (p.EARLY_ARRIVAL_MINUTES ?? 30) * 60000 || now > start + (p.ARRIVAL_GRACE_MINUTES ?? 15) * 60000) throw Object.assign(new Error('Check-in is outside the permitted arrival window.'), { status: 409 })
    // This is the durable occupancy write. Bay inventory derives its OCCUPIED state from this reservation row.
    await connection.execute(`UPDATE reservations SET status='OCCUPIED',checkin_time=UTC_TIMESTAMP() WHERE reservation_id=?`, [reservationId])
    await connection.execute(`INSERT INTO gate_events (reservation_id,actor_user_id,event_type,scanned_value,result,notes) VALUES (?,?, 'CHECK_IN',?,'SUCCESS','Gate check-in verified')`, [reservationId, actorUserId, row.reservationCode])
    await connection.execute(`INSERT INTO notifications (user_id,title,message,notification_type) VALUES (?,?,?,'ACCESS')`, [row.userId, 'Campus entry recorded', `Entry has been recorded for ${row.reservationCode}. Your parking window is now active.`])
    await appendAudit(connection, { actorUserId, actionType: 'GATE_CHECK_IN', entityType: 'RESERVATION', entityId: row.reservationCode, verdict: 'SUCCESS', details: { reservationId } })
    return { ...row, startTime: isoUtc(row.startTime), endTime: isoUtc(row.endTime), status: 'OCCUPIED', checkinTime: new Date().toISOString() }
  })
}

export async function getMysqlOverview() {
  const policyRows = await query(`SELECT rule_key AS ruleKey,rule_value AS ruleValue FROM rule_configs WHERE rule_key IN ('EXIT_GRACE_MINUTES','CLEARANCE_BUFFER_MINUTES')`)
  const policy = Object.fromEntries(policyRows.map(row => [row.ruleKey, Number(row.ruleValue)]))
  const liveBufferMinutes = Math.max(0, Math.floor((policy.EXIT_GRACE_MINUTES || 0) + (policy.CLEARANCE_BUFFER_MINUTES || 0)))
  const [counts] = await query(`SELECT
    (SELECT COUNT(*) FROM parking_slots WHERE is_archived=0) AS totalSlots,
    (SELECT COUNT(*) FROM parking_slots s JOIN parking_zones z ON z.zone_id=s.zone_id WHERE s.is_archived=0 AND s.operational_status='AVAILABLE' AND z.is_active=1 AND NOT EXISTS(SELECT 1 FROM priority_vehicle_assignments p WHERE p.slot_id=s.slot_id AND p.is_active=1 AND (p.valid_until IS NULL OR p.valid_until>=UTC_DATE())) AND NOT EXISTS(SELECT 1 FROM reservations r WHERE r.slot_id=s.slot_id AND r.status IN ('RESERVED','OCCUPIED','EXIT_DECLARED') AND DATE_ADD(r.end_time,INTERVAL ${liveBufferMinutes} MINUTE)>UTC_TIMESTAMP())) AS available,
    (SELECT COUNT(DISTINCT s.slot_id) FROM parking_slots s WHERE s.is_archived=0 AND (EXISTS(SELECT 1 FROM priority_vehicle_assignments p WHERE p.slot_id=s.slot_id AND p.is_active=1 AND (p.valid_until IS NULL OR p.valid_until>=UTC_DATE())) OR EXISTS(SELECT 1 FROM reservations r WHERE r.slot_id=s.slot_id AND r.status IN ('OCCUPIED','EXIT_DECLARED') AND DATE_ADD(r.end_time,INTERVAL ${liveBufferMinutes} MINUTE)>UTC_TIMESTAMP()))) AS occupied,
    (SELECT COUNT(*) FROM parking_slots WHERE is_archived=0 AND operational_status='MAINTENANCE') AS maintenance,
    (SELECT COUNT(*) FROM reservations WHERE status IN ('RESERVED','OCCUPIED','EXIT_DECLARED')) AS activeReservations,
    (SELECT COUNT(*) FROM reservations WHERE DATE(created_at)=UTC_DATE()) AS todayReservations,
    (SELECT COUNT(*) FROM violations WHERE payment_status='UNPAID') AS pendingViolations,
    (SELECT COUNT(*) FROM users WHERE account_status='ACTIVE') AS activeUsers`)
  const zones = await query(`SELECT z.zone_id AS zoneId,z.zone_code AS zoneCode,z.zone_name AS zoneName,z.allowed_roles AS allowedRoles,z.total_capacity AS totalCapacity,COUNT(s.slot_id) AS slotCount,SUM(CASE WHEN EXISTS(SELECT 1 FROM priority_vehicle_assignments p WHERE p.slot_id=s.slot_id AND p.is_active=1 AND (p.valid_until IS NULL OR p.valid_until>=UTC_DATE())) OR EXISTS(SELECT 1 FROM reservations r WHERE r.slot_id=s.slot_id AND r.status IN ('OCCUPIED','EXIT_DECLARED') AND DATE_ADD(r.end_time,INTERVAL ${liveBufferMinutes} MINUTE)>UTC_TIMESTAMP()) THEN 1 ELSE 0 END) AS occupied FROM parking_zones z LEFT JOIN parking_slots s ON s.zone_id=z.zone_id AND s.is_archived=0 GROUP BY z.zone_id ORDER BY z.zone_id`)
  const recentReservations = await listReservations({})
  const recentActivity = await listAudit()
  const trendRows = await query(`SELECT DATE_FORMAT(created_at,'%a') AS day,COUNT(*) AS reservations FROM reservations WHERE created_at>=DATE_SUB(UTC_DATE(),INTERVAL 6 DAY) GROUP BY DATE(created_at),DATE_FORMAT(created_at,'%a') ORDER BY DATE(created_at)`)
  const occupancyTrend = trendRows.map(row => ({ day: row.day, occupancy: Number(row.reservations), reservations: Number(row.reservations) }))
  const totalSlots = Number(counts.totalSlots)
  const reserved = Math.max(0, Number(counts.activeReservations) - Number(counts.occupied))
  return {
    stats: { ...Object.fromEntries(Object.entries(counts).map(([key, value]) => [key, Number(value)])), reserved, utilization: totalSlots ? Math.round((totalSlots - Number(counts.available) - Number(counts.maintenance)) / totalSlots * 100) : 0 },
    zones: zones.map(zone => ({ ...zone, allowedRoles: jsonArray(zone.allowedRoles), occupied: Number(zone.occupied || 0), available: Math.max(0, Number(zone.slotCount) - Number(zone.occupied || 0)), utilization: Number(zone.slotCount) ? Math.round(Number(zone.occupied || 0) / Number(zone.slotCount) * 100) : 0 })),
    occupancyTrend,
    recentReservations: recentReservations.slice(0, 5), recentActivity: recentActivity.slice(0, 5),
  }
}

export async function pingMysql() {
  const [rows] = await pool.query('SELECT 1 AS ok')
  return Boolean(rows[0]?.ok)
}

export async function listNotifications() {
  const rows = await query(`SELECT n.notification_id AS notificationId,n.user_id AS userId,u.full_name AS userName,u.role AS userRole,n.title,n.message,n.notification_type AS type,n.is_read AS isRead,n.created_at AS createdAt FROM notifications n JOIN users u ON u.user_id=n.user_id ORDER BY n.created_at DESC LIMIT 100`)
  return rows.map(row => ({ ...row, isRead: toBool(row.isRead) }))
}

export async function updateZoneStatusMySQL(id, active, actorUserId = 1) {
  return withTransaction(async connection => {
    const [rows] = await connection.execute(`SELECT zone_code AS zoneCode,zone_name AS zoneName,is_active AS isActive FROM parking_zones WHERE zone_id=? FOR UPDATE`, [id])
    if (!rows[0]) throw Object.assign(new Error('Parking zone was not found.'), { status: 404 })
    if (!active) {
      const [bufferRows] = await connection.execute(`SELECT rule_value AS ruleValue FROM rule_configs WHERE rule_key IN ('EXIT_GRACE_MINUTES','CLEARANCE_BUFFER_MINUTES')`)
      const handoverBuffer = Math.max(0, bufferRows.reduce((sum, row) => sum + Number(row.ruleValue || 0), 0))
      const [reservations] = await connection.execute(`SELECT reservation_id FROM reservations r JOIN parking_slots s ON s.slot_id=r.slot_id WHERE s.zone_id=? AND r.status IN ('RESERVED','OCCUPIED','EXIT_DECLARED') AND DATE_ADD(r.end_time,INTERVAL ${handoverBuffer} MINUTE)>UTC_TIMESTAMP() LIMIT 1 FOR UPDATE`, [id])
      const [priority] = await connection.execute(`SELECT assignment_id FROM priority_vehicle_assignments a JOIN parking_slots s ON s.slot_id=a.slot_id WHERE s.zone_id=? AND a.is_active=1 AND (a.valid_until IS NULL OR a.valid_until>=UTC_DATE()) LIMIT 1 FOR UPDATE`, [id])
      if (reservations.length || priority.length) throw Object.assign(new Error('This zone has upcoming/active reservations or dedicated priority assignments. Reassign or clear them before closing the zone.'), { status: 409 })
    }
    await connection.execute(`UPDATE parking_zones SET is_active=? WHERE zone_id=?`, [active ? 1 : 0, id])
    await appendAudit(connection, { actorUserId, actionType: active ? 'ZONE_OPENED' : 'ZONE_LOCKED', entityType: 'PARKING_ZONE', entityId: rows[0].zoneCode, verdict: 'SUCCESS', details: { zone: rows[0].zoneName } })
    return { zoneId: Number(id), zoneCode: rows[0].zoneCode, isActive: active }
  })
}

export async function updateSlotStatusMySQL(id, status, actorUserId = 1) {
  return withTransaction(async connection => {
    const [rows] = await connection.execute(`SELECT slot_number AS slotNumber,operational_status AS oldStatus FROM parking_slots WHERE slot_id=? FOR UPDATE`, [id])
    if (!rows[0]) throw Object.assign(new Error('Parking bay was not found.'), { status: 404 })
    if (status !== 'AVAILABLE') {
      const [bufferRows] = await connection.execute(`SELECT rule_value AS ruleValue FROM rule_configs WHERE rule_key IN ('EXIT_GRACE_MINUTES','CLEARANCE_BUFFER_MINUTES')`)
      const handoverBuffer = Math.max(0, bufferRows.reduce((sum, row) => sum + Number(row.ruleValue || 0), 0))
      const [active] = await connection.execute(`SELECT reservation_id FROM reservations WHERE slot_id=? AND status IN ('RESERVED','OCCUPIED','EXIT_DECLARED') AND DATE_ADD(end_time,INTERVAL ${handoverBuffer} MINUTE)>UTC_TIMESTAMP() LIMIT 1 FOR UPDATE`, [id])
      const [priority] = await connection.execute(`SELECT assignment_id FROM priority_vehicle_assignments WHERE slot_id=? AND is_active=1 AND (valid_until IS NULL OR valid_until>=UTC_DATE()) LIMIT 1 FOR UPDATE`, [id])
      if (active.length || priority.length) throw Object.assign(new Error('This bay has an upcoming/active reservation or dedicated priority assignment. It cannot be closed until the allocation is cancelled or revoked.'), { status: 409 })
    }
    await connection.execute(`UPDATE parking_slots SET operational_status=? WHERE slot_id=?`, [status, id])
    await appendAudit(connection, { actorUserId, actionType: 'SLOT_STATUS_CHANGED', entityType: 'PARKING_SLOT', entityId: rows[0].slotNumber, verdict: 'SUCCESS', details: { from: rows[0].oldStatus, to: status } })
    return { slotId: Number(id), slotNumber: rows[0].slotNumber, operationalStatus: status }
  })
}
