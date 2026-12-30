import { Router } from 'express'
import crypto from 'node:crypto'
import { query, withTransaction } from '../db.js'
import { requireAdmin } from '../middleware/auth.js'
import { randomToken } from '../services/security.js'

const router = Router()
router.use(requireAdmin)
const asyncRoute = fn => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next)
const parseArray = value => Array.isArray(value) ? value : (typeof value === 'string' ? JSON.parse(value || '[]') : [])
const code = prefix => `${prefix}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`

async function audit(connection, actor, action, entity, id, details = {}) {
  const [last] = await connection.execute(`SELECT event_hash AS eventHash FROM audit_logs ORDER BY audit_id DESC LIMIT 1 FOR UPDATE`)
  const previous = last[0]?.eventHash || 'GENESIS'
  const now = new Date().toISOString().slice(0, 19).replace('T', ' ')
  const hash = crypto.createHash('sha256').update(`${previous}|${now}|${action}|${entity}|${id}|SUCCESS|${JSON.stringify(details)}`).digest('hex')
  await connection.execute(`INSERT INTO audit_logs (actor_user_id,action_type,entity_type,entity_id,verdict,ip_address,details,previous_hash,event_hash,created_at) VALUES (?,?,?,?, 'SUCCESS','127.0.0.1',?,?,?,?)`, [actor, action, entity, String(id), JSON.stringify(details), previous, hash, now])
}


router.post('/gate/priority-entry', asyncRoute(async (req, res) => {
  const assignmentId = Number(req.body?.assignmentId)
  if (!assignmentId) return res.status(400).json({ message: 'A valid priority assignment is required.' })
  const result = await withTransaction(async connection => {
    const [rows] = await connection.execute(`SELECT a.assignment_id AS assignmentId,a.access_code AS accessCode,a.is_active AS isActive,a.valid_from AS validFrom,a.valid_until AS validUntil,u.user_id AS userId,u.full_name AS fullName,u.role,u.account_status AS accountStatus,v.registration_number AS registrationNumber,v.permit_status AS permitStatus,v.permit_valid_until AS permitValidUntil,s.slot_number AS slotNumber,s.operational_status AS bayStatus,z.zone_name AS zoneName,z.is_active AS zoneActive FROM priority_vehicle_assignments a JOIN users u ON u.user_id=a.user_id JOIN vehicles v ON v.vehicle_id=a.vehicle_id JOIN parking_slots s ON s.slot_id=a.slot_id JOIN parking_zones z ON z.zone_id=s.zone_id WHERE a.assignment_id=? FOR UPDATE`, [assignmentId])
    const assignment = rows[0]
    if (!assignment || !Number(assignment.isActive)) throw Object.assign(new Error('This priority pass is not active.'), { status: 409 })
    if (assignment.accountStatus !== 'ACTIVE' || assignment.permitStatus !== 'ACTIVE' || (assignment.permitValidUntil && new Date(assignment.permitValidUntil).getTime() < Date.now()) || assignment.bayStatus !== 'AVAILABLE' || !Number(assignment.zoneActive)) throw Object.assign(new Error('The assigned account, vehicle permit or dedicated bay is no longer active.'), { status: 409 })
    if (new Date(assignment.validFrom).getTime() > Date.now() || (assignment.validUntil && new Date(assignment.validUntil).getTime() < Date.now())) throw Object.assign(new Error('This priority pass is outside its validity period.'), { status: 409 })
    await connection.execute(`INSERT INTO priority_access_events (assignment_id,event_type,actor_user_id,event_details) VALUES (?,'ENTRY_RECORDED',?,?)`, [assignmentId, req.user.userId, JSON.stringify({ operator: req.user.fullName, bay: assignment.slotNumber })])
    await connection.execute(`INSERT INTO gate_events (priority_assignment_id,actor_user_id,event_type,scanned_value,result,notes) VALUES (?,?, 'PRIORITY_ENTRY',?,'SUCCESS','Dedicated priority bay pass validated and entry recorded')`, [assignmentId, req.user.userId, assignment.accessCode])
    await connection.execute(`INSERT INTO notifications (user_id,title,message,notification_type) VALUES (?,?,?,'ACCESS')`, [assignment.userId, 'Priority entry recorded', `Entry has been recorded for vehicle ${assignment.registrationNumber} at dedicated bay ${assignment.slotNumber}.`])
    await audit(connection, req.user.userId, 'PRIORITY_ENTRY_RECORDED', 'PRIORITY_ASSIGNMENT', assignmentId, { user: assignment.fullName, vehicle: assignment.registrationNumber, slot: assignment.slotNumber })
    return { ...assignment, entryRecordedAt: new Date().toISOString(), message: 'Priority pass validated. The assigned bay remains dedicated to this vehicle.' }
  })
  res.json(result)
}))

router.get('/priority-access', asyncRoute(async (req, res) => {
  const rows = await query(`SELECT a.assignment_id AS assignmentId,a.user_id AS userId,u.full_name AS fullName,u.institutional_id AS institutionalId,u.email,u.phone,u.role,v.vehicle_id AS vehicleId,v.registration_number AS registrationNumber,v.make_model AS makeModel,v.vehicle_type AS vehicleType,s.slot_id AS slotId,s.slot_number AS slotNumber,z.zone_name AS zoneName,a.access_code AS accessCode,a.valid_from AS validFrom,a.valid_until AS validUntil,a.is_active AS isActive,a.created_at AS createdAt FROM priority_vehicle_assignments a JOIN users u ON u.user_id=a.user_id JOIN vehicles v ON v.vehicle_id=a.vehicle_id JOIN parking_slots s ON s.slot_id=a.slot_id JOIN parking_zones z ON z.zone_id=s.zone_id ORDER BY a.is_active DESC,u.role,u.full_name`)
  res.json(rows.map(row => ({ ...row, isActive: Boolean(row.isActive) })))
}))

router.get('/priority-access/slots', asyncRoute(async (req, res) => {
  const role = String(req.query.role || '').toUpperCase()
  const vehicleType = String(req.query.vehicleType || '').toUpperCase()
  if (!['FACULTY','PRINCIPAL'].includes(role)) return res.status(400).json({ message: 'Choose Faculty or Principal.' })
  if (!['TWO_WHEELER','FOUR_WHEELER'].includes(vehicleType)) return res.status(400).json({ message: 'Choose a two-wheeler or four-wheeler category.' })
  const rows = await query(`SELECT s.slot_id AS slotId,s.slot_number AS slotNumber,s.vehicle_type AS vehicleType,s.reserved_for_role AS reservedForRole,z.zone_id AS zoneId,z.zone_name AS zoneName,z.allowed_roles AS allowedRoles FROM parking_slots s JOIN parking_zones z ON z.zone_id=s.zone_id LEFT JOIN priority_vehicle_assignments a ON a.slot_id=s.slot_id AND a.is_active=1 AND (a.valid_until IS NULL OR a.valid_until>=UTC_DATE()) WHERE s.is_archived=0 AND s.operational_status='AVAILABLE' AND z.is_active=1 AND s.vehicle_type IN (?, 'ANY') AND (s.reserved_for_role=? OR s.reserved_for_role IS NULL) AND a.assignment_id IS NULL ORDER BY z.zone_name,s.slot_number`, [vehicleType, role])
  res.json(rows.filter(row => parseArray(row.allowedRoles).includes(role)).map(row => ({ ...row, allowedRoles: parseArray(row.allowedRoles) })))
}))

router.post('/priority-access', asyncRoute(async (req, res) => {
  const userId = Number(req.body?.userId)
  const vehicleId = Number(req.body?.vehicleId)
  const slotId = Number(req.body?.slotId)
  const validUntil = req.body?.validUntil || null
  if (!Number.isSafeInteger(userId) || !Number.isSafeInteger(vehicleId) || !Number.isSafeInteger(slotId)) return res.status(400).json({ message: 'Select an existing faculty/principal account, its approved vehicle and a dedicated bay.' })
  const qrToken = randomToken()
  const accessCode = code('PW-PRIORITY')
  const result = await withTransaction(async connection => {
    const [userRows] = await connection.execute(`SELECT user_id AS userId,full_name AS fullName,role,account_status AS accountStatus,institutional_id AS institutionalId FROM users WHERE user_id=? FOR UPDATE`, [userId])
    const user = userRows[0]
    if (!user || !['FACULTY','PRINCIPAL'].includes(user.role) || user.accountStatus !== 'ACTIVE') throw Object.assign(new Error('Select an active faculty or principal account.'), { status: 409 })
    const [vehicleRows] = await connection.execute(`SELECT vehicle_id AS vehicleId,registration_number AS registrationNumber,vehicle_type AS vehicleType,make_model AS makeModel,permit_status AS permitStatus FROM vehicles WHERE vehicle_id=? AND user_id=? FOR UPDATE`, [vehicleId,userId])
    const vehicle = vehicleRows[0]
    if (!vehicle || vehicle.permitStatus !== 'ACTIVE') throw Object.assign(new Error('Select a vehicle already approved for this person.'), { status: 409 })
    const [slotRows] = await connection.execute(`SELECT s.slot_id AS slotId,s.slot_number AS slotNumber,s.vehicle_type AS vehicleType,s.reserved_for_role AS reservedForRole,s.operational_status AS operationalStatus,z.zone_name AS zoneName,z.allowed_roles AS allowedRoles,z.is_active AS zoneActive FROM parking_slots s JOIN parking_zones z ON z.zone_id=s.zone_id WHERE s.slot_id=? AND s.is_archived=0 FOR UPDATE`, [slotId])
    const slot = slotRows[0]
    if (!slot || slot.operationalStatus !== 'AVAILABLE' || !Number(slot.zoneActive)) throw Object.assign(new Error('Select an operational available bay.'), { status: 409 })
    const allowed = parseArray(slot.allowedRoles)
    if (!allowed.includes(user.role) || (slot.reservedForRole && slot.reservedForRole !== user.role)) throw Object.assign(new Error('The selected bay is not allocated to this role.'), { status: 409 })
    if (slot.vehicleType !== 'ANY' && slot.vehicleType !== vehicle.vehicleType) throw Object.assign(new Error('The bay category does not match the selected vehicle.'), { status: 409 })
    const [duplicate] = await connection.execute(`SELECT assignment_id FROM priority_vehicle_assignments WHERE vehicle_id=? AND is_active=1 AND (valid_until IS NULL OR valid_until>=UTC_DATE()) LIMIT 1 FOR UPDATE`, [vehicleId])
    if (duplicate.length) throw Object.assign(new Error('This vehicle already has an active priority pass.'), { status: 409 })
    const [occupied] = await connection.execute(`SELECT reservation_id FROM reservations WHERE slot_id=? AND status IN ('RESERVED','OCCUPIED','EXIT_DECLARED') AND end_time>UTC_TIMESTAMP() LIMIT 1 FOR UPDATE`, [slotId])
    if (occupied.length) throw Object.assign(new Error('This bay has an upcoming or active reservation.'), { status: 409 })
    const [assigned] = await connection.execute(`SELECT assignment_id FROM priority_vehicle_assignments WHERE slot_id=? AND is_active=1 AND (valid_until IS NULL OR valid_until>=UTC_DATE()) LIMIT 1 FOR UPDATE`, [slotId])
    if (assigned.length) throw Object.assign(new Error('This bay is already assigned to another priority vehicle.'), { status: 409 })
    const [insert] = await connection.execute(`INSERT INTO priority_vehicle_assignments (user_id,vehicle_id,slot_id,qr_token,access_code,valid_from,valid_until,is_active,created_by) VALUES (?,?,?,?,?,UTC_DATE(),?,1,?)`, [userId,vehicleId,slotId,qrToken,accessCode,validUntil,req.user.userId])
    await connection.execute(`INSERT INTO notifications (user_id,title,message,notification_type) VALUES (?,?,?,'ACCESS')`, [userId, 'Priority parking pass assigned', `Your ${user.role.toLowerCase()} parking pass is now active for bay ${slot.slotNumber}.`])
    await audit(connection, req.user.userId, 'PRIORITY_ACCESS_ASSIGNED', 'PRIORITY_ASSIGNMENT', insert.insertId, { userId, vehicleId, slotId, accessCode })
    return { assignmentId:Number(insert.insertId),userId,fullName:user.fullName,institutionalId:user.institutionalId,role:user.role,vehicleId,registrationNumber:vehicle.registrationNumber,makeModel:vehicle.makeModel,vehicleType:vehicle.vehicleType,slotId,slotNumber:slot.slotNumber,zoneName:slot.zoneName,accessCode,qrToken,validFrom:new Date().toISOString().slice(0,10),validUntil,isActive:true }
  })
  res.status(201).json({ ...result, message:'Priority pass assigned to the existing verified account and approved vehicle.' })
}))

router.put('/priority-access/:id/revoke', asyncRoute(async (req, res) => {
  const reason = String(req.body?.reason || 'Revoked by campus administration').trim()
  const result = await withTransaction(async connection => {
    const [rows] = await connection.execute(`SELECT assignment_id AS assignmentId,access_code AS accessCode,is_active AS isActive,user_id AS userId FROM priority_vehicle_assignments WHERE assignment_id=? FOR UPDATE`, [req.params.id])
    if (!rows[0]) throw Object.assign(new Error('Priority assignment not found.'), { status: 404 })
    if (!Number(rows[0].isActive)) return rows[0]
    await connection.execute(`UPDATE priority_vehicle_assignments SET is_active=0,revoked_at=UTC_TIMESTAMP(),revoke_reason=? WHERE assignment_id=?`, [reason, req.params.id])
    await connection.execute(`INSERT INTO notifications (user_id,title,message,notification_type) VALUES (?,?,?,'WARNING')`, [rows[0].userId, 'Priority parking access revoked', `Your priority parking pass ${rows[0].accessCode} has been revoked. Contact campus administration for details.`])
    await audit(connection, req.user.userId, 'PRIORITY_ACCESS_REVOKED', 'PRIORITY_ASSIGNMENT', req.params.id, { reason })
    return { ...rows[0], isActive: 0, revokeReason: reason }
  })
  res.json(result)
}))

router.post('/zones', asyncRoute(async (req, res) => {
  const zoneName = String(req.body?.zoneName || '').trim()
  const description = String(req.body?.description || '').trim() || null
  const allocations = Array.isArray(req.body?.allocations) ? req.body.allocations : []
  const validRoles = ['STUDENT','FACULTY','PRINCIPAL','VISITOR']
  const validTypes = ['TWO_WHEELER','FOUR_WHEELER']
  if (!zoneName) return res.status(400).json({ message: 'Enter a parking zone name.' })
  if (!allocations.length || allocations.some(a => !validRoles.includes(String(a.role).toUpperCase()) || !validTypes.includes(String(a.vehicleType).toUpperCase()) || !Number.isInteger(Number(a.count)) || Number(a.count)<0 || Number(a.count)>500)) {
    return res.status(400).json({ message: 'Enter valid slot quantities for each role and vehicle category.' })
  }
  const activeAllocations = allocations.filter(a => Number(a.count) > 0)
  if (!activeAllocations.length) return res.status(400).json({ message: 'Allocate at least one parking bay.' })
  const created = await withTransaction(async connection => {
    const temporaryCode = `NEW-${crypto.randomBytes(5).toString('hex').toUpperCase()}`
    const totalCapacity = activeAllocations.reduce((sum,a)=>sum+Number(a.count),0)
    const allowedRoles = [...new Set(activeAllocations.map(a => String(a.role).toUpperCase()))]
    const [zoneInsert] = await connection.execute(
      `INSERT INTO parking_zones (zone_code,zone_name,description,allowed_roles,zone_type,total_capacity,is_active) VALUES (?,?,?,?,'MIXED',?,1)`,
      [temporaryCode, zoneName, description, JSON.stringify(allowedRoles), totalCapacity],
    )
    const zoneCode = `ZONE-${String(zoneInsert.insertId).padStart(3,'0')}`
    await connection.execute(`UPDATE parking_zones SET zone_code=? WHERE zone_id=?`, [zoneCode, zoneInsert.insertId])
    const counters = new Map()
    let createdBays = 0
    for (const allocation of activeAllocations) {
      const role = String(allocation.role).toUpperCase()
      const vehicleType = String(allocation.vehicleType).toUpperCase()
      const allocationKey = `${role}:${vehicleType}`
      const [savedAllocation] = await connection.execute(
        `INSERT INTO zone_capacity_allocations (zone_id,account_role,vehicle_type,slot_count) VALUES (?,?,?,?)
         ON DUPLICATE KEY UPDATE slot_count=VALUES(slot_count)`,
        [zoneInsert.insertId, role, vehicleType, Number(allocation.count)],
      )
      void savedAllocation
      counters.set(allocationKey, 0)
      for (let i=0; i<Number(allocation.count); i++) {
        const sequence = ++createdBays
        const localSequence = i + 1
        const slotNumber = `${zoneCode}-${role.slice(0,3)}-${vehicleType==='TWO_WHEELER'?'2W':'4W'}-${String(localSequence).padStart(3,'0')}`
        await connection.execute(
          `INSERT INTO parking_slots (zone_id,slot_number,vehicle_type,reserved_for_role,operational_status,is_accessible,is_covered) VALUES (?,?,?,?,'AVAILABLE',0,0)`,
          [zoneInsert.insertId, slotNumber, vehicleType, role],
        )
      }
    }
    await audit(connection, req.user.userId, 'PARKING_ZONE_CREATED', 'PARKING_ZONE', zoneInsert.insertId, { zoneCode, zoneName, totalCapacity, allocations: activeAllocations })
    return { zoneId: Number(zoneInsert.insertId), zoneCode, totalCapacity, allowedRoles, createdBays }
  })
  res.status(201).json({ ...created, zoneName, isActive: true, message: `${created.createdBays} numbered bays generated automatically.` })
}))

router.delete('/slots/:id', asyncRoute(async (req, res) => {
  const slotId = Number(req.params.id)
  if (!Number.isSafeInteger(slotId) || slotId <= 0) return res.status(400).json({ message: 'Choose a valid parking bay.' })
  const result = await withTransaction(async connection => {
    const [rows] = await connection.execute(
      `SELECT slot_id AS slotId,zone_id AS zoneId,slot_number AS slotNumber,vehicle_type AS vehicleType,reserved_for_role AS reservedForRole FROM parking_slots WHERE slot_id=? AND is_archived=0 FOR UPDATE`,
      [slotId],
    )
    const slot = rows[0]
    if (!slot) throw Object.assign(new Error('Parking bay was not found. Refresh the register and try again.'), { status: 404 })

    const [reservationRows] = await connection.execute(`SELECT COUNT(*) AS total FROM reservations WHERE slot_id=?`, [slotId])
    const [priorityRows] = await connection.execute(`SELECT COUNT(*) AS total FROM priority_vehicle_assignments WHERE slot_id=?`, [slotId])
    const hasHistory = Number(reservationRows[0]?.total || 0) > 0 || Number(priorityRows[0]?.total || 0) > 0
    if (hasHistory) {
      // Keep the slot row so reservations, QR passes and audit history retain valid foreign keys.
      await connection.execute(`UPDATE parking_slots SET is_archived=1,operational_status='UNAVAILABLE' WHERE slot_id=?`, [slotId])
    } else {
      await connection.execute(`DELETE FROM parking_slots WHERE slot_id=?`, [slotId])
    }
    await connection.execute(`UPDATE parking_zones SET total_capacity=GREATEST(total_capacity-1,0) WHERE zone_id=?`, [slot.zoneId])
    if (slot.reservedForRole && ['TWO_WHEELER', 'FOUR_WHEELER'].includes(slot.vehicleType)) {
      await connection.execute(
        `UPDATE zone_capacity_allocations SET slot_count=GREATEST(slot_count-1,0) WHERE zone_id=? AND account_role=? AND vehicle_type=?`,
        [slot.zoneId, slot.reservedForRole, slot.vehicleType],
      )
    }
    await audit(connection, req.user.userId, hasHistory ? 'PARKING_BAY_ARCHIVED' : 'PARKING_BAY_DELETED', 'PARKING_SLOT', slot.slotNumber, {
      zoneId: Number(slot.zoneId), vehicleType: slot.vehicleType, reservedForRole: slot.reservedForRole, historyPreserved: hasHistory,
    })
    return { slotId, slotNumber: slot.slotNumber, zoneId: Number(slot.zoneId), deleted: !hasHistory, archived: hasHistory }
  })
  res.json({ ...result, message: result.archived ? `${result.slotNumber} was archived from active inventory; all reservation and priority-pass history was preserved.` : `${result.slotNumber} was removed from the parking inventory.` })
}))

router.delete('/zones/:id', asyncRoute(async (req, res) => {
  const zoneId = Number(req.params.id)
  if (!Number.isSafeInteger(zoneId) || zoneId <= 0) return res.status(400).json({ message: 'Choose a valid parking zone.' })
  const result = await withTransaction(async connection => {
    // Lock bay rows before the zone row (the customer booking flow also locks
    // bay rows before inserting a reservation), preventing a concurrent booking.
    await connection.execute(`SELECT slot_id FROM parking_slots WHERE zone_id=? ORDER BY slot_id FOR UPDATE`, [zoneId])
    const [zoneRows] = await connection.execute(
      `SELECT zone_id AS zoneId,zone_code AS zoneCode,zone_name AS zoneName FROM parking_zones WHERE zone_id=? FOR UPDATE`,
      [zoneId],
    )
    const zone = zoneRows[0]
    if (!zone) throw Object.assign(new Error('Parking zone was not found. Refresh the register and try again.'), { status: 404 })
    const [[reservationHistory]] = await connection.execute(
      `SELECT COUNT(*) AS total FROM reservations r JOIN parking_slots s ON s.slot_id=r.slot_id WHERE s.zone_id=?`,
      [zoneId],
    )
    const [[priorityHistory]] = await connection.execute(
      `SELECT COUNT(*) AS total FROM priority_vehicle_assignments a JOIN parking_slots s ON s.slot_id=a.slot_id WHERE s.zone_id=?`,
      [zoneId],
    )
    const hasHistory = Number(reservationHistory?.total || 0) > 0 || Number(priorityHistory?.total || 0) > 0
    if (hasHistory) {
      // Historical bays must remain available to reservation/pass joins; deactivate the zone instead.
      await connection.execute(`UPDATE parking_zones SET is_active=0 WHERE zone_id=?`, [zoneId])
      await audit(connection, req.user.userId, 'PARKING_ZONE_DEACTIVATED', 'PARKING_ZONE', zoneId, { zoneCode: zone.zoneCode, zoneName: zone.zoneName, historyPreserved: true })
      return { zoneId, zoneCode: zone.zoneCode, deleted: false, deactivated: true }
    }

    await connection.execute(`DELETE FROM parking_slots WHERE zone_id=?`, [zoneId])
    await connection.execute(`DELETE FROM parking_zones WHERE zone_id=?`, [zoneId])
    await audit(connection, req.user.userId, 'PARKING_ZONE_DELETED', 'PARKING_ZONE', zoneId, { zoneCode: zone.zoneCode, zoneName: zone.zoneName })
    return { zoneId, zoneCode: zone.zoneCode, deleted: true, deactivated: false }
  })
  res.json({ ...result, message: result.deactivated ? `${result.zoneCode} was marked inactive. Its bays and reservation/priority-pass history were preserved.` : `${result.zoneCode} was removed from the parking inventory.` })
}))

router.put('/vehicles/:id/permit', asyncRoute(async (req, res) => {
  const status = String(req.body?.status || '').toUpperCase()
  const validUntil = req.body?.validUntil || null
  if (!['ACTIVE','REVOKED'].includes(status)) return res.status(400).json({ message: 'Invalid permit decision.' })
  if (validUntil && !/^\d{4}-\d{2}-\d{2}$/.test(String(validUntil))) return res.status(400).json({ message: 'Permit validity must use a valid YYYY-MM-DD date.' })
  const result = await withTransaction(async connection => {
    const [rows] = await connection.execute(`SELECT user_id AS userId,registration_number AS registrationNumber,permit_status AS oldStatus FROM vehicles WHERE vehicle_id=? FOR UPDATE`, [req.params.id])
    if (!rows[0]) throw Object.assign(new Error('Vehicle not found.'), { status: 404 })
    await connection.execute(`UPDATE vehicles SET permit_status=?,permit_valid_until=CASE WHEN ? IS NOT NULL THEN ? WHEN ?='ACTIVE' AND permit_valid_until IS NULL THEN DATE_ADD(UTC_DATE(),INTERVAL 1 YEAR) ELSE permit_valid_until END WHERE vehicle_id=?`, [status, validUntil, validUntil, status, req.params.id])
    await connection.execute(`INSERT INTO notifications (user_id,title,message,notification_type) VALUES (?,?,?,'ACCESS')`, [rows[0].userId, `Vehicle permit ${status.toLowerCase()}`, `${rows[0].registrationNumber}: your vehicle permit status is now ${status.toLowerCase()}.`])
    await audit(connection, req.user.userId, 'VEHICLE_PERMIT_CHANGED', 'VEHICLE', req.params.id, { registrationNumber: rows[0].registrationNumber, from: rows[0].oldStatus, to: status, validUntil })
    return { vehicleId: Number(req.params.id), status }
  })
  res.json(result)
}))

router.get('/visitor-requests', asyncRoute(async (req,res) => {
  const rows = await query(`SELECT vr.visitor_request_id AS requestId,vr.user_id AS userId,u.full_name AS fullName,u.email,u.phone,vr.host_name AS hostName,vr.visit_purpose AS visitPurpose,vr.visit_date AS visitDate,vr.request_status AS requestStatus,vr.reviewed_at AS reviewedAt,vr.created_at AS createdAt FROM visitor_requests vr JOIN users u ON u.user_id=vr.user_id ORDER BY CASE WHEN vr.request_status='PENDING' THEN 0 ELSE 1 END,vr.created_at DESC LIMIT 200`)
  res.json(rows)
}))

router.put('/visitor-requests/:id/review', asyncRoute(async (req,res) => {
  const decision = String(req.body?.decision || '').toUpperCase()
  const note = String(req.body?.note || '').trim() || null
  if (!['APPROVED','REJECTED'].includes(decision)) return res.status(400).json({message:'Choose approve or reject.'})
  const result = await withTransaction(async connection => {
    const [rows] = await connection.execute(`SELECT vr.visitor_request_id AS requestId,vr.user_id AS userId,vr.request_status AS requestStatus,u.full_name AS fullName FROM visitor_requests vr JOIN users u ON u.user_id=vr.user_id WHERE vr.visitor_request_id=? FOR UPDATE`, [req.params.id])
    const row = rows[0]
    if (!row) throw Object.assign(new Error('Visitor request not found.'),{status:404})
    if (row.requestStatus !== 'PENDING') throw Object.assign(new Error('This visitor request has already been reviewed.'),{status:409})
    await connection.execute(`UPDATE visitor_requests SET request_status=?,reviewed_by=?,reviewed_at=UTC_TIMESTAMP(),review_note=? WHERE visitor_request_id=?`, [decision,req.user.userId,note,req.params.id])
    await connection.execute(`UPDATE users SET account_status=? WHERE user_id=?`, [decision==='APPROVED'?'ACTIVE':'INACTIVE',row.userId])
    await connection.execute(`INSERT INTO notifications (user_id,title,message,notification_type) VALUES (?,?,?,'ACCESS')`, [row.userId,`Visitor request ${decision.toLowerCase()}`,decision==='APPROVED'?'Your campus visit request has been approved. You may now sign in and reserve an eligible visitor bay.':`Your campus visit request was not approved.${note?` Note: ${note}`:''}`])
    await audit(connection,req.user.userId,`VISITOR_REQUEST_${decision}`,'VISITOR_REQUEST',req.params.id,{user:row.fullName,note})
    return {requestId:Number(req.params.id),userId:Number(row.userId),decision}
  })
  res.json(result)
}))

router.post('/roster/import', asyncRoute(async (req, res) => {
  const entries = req.body?.entries
  if (!Array.isArray(entries) || !entries.length) return res.status(400).json({ message: 'Upload a CSV containing USN or roll_number values.' })
  if (entries.length > 5000) return res.status(413).json({ message: 'Import is limited to 5,000 USNs per upload.' })
  const normalized = entries.map(entry => ({
    institutionalId: String(entry?.institutionalId || entry?.identifier || entry?.usn || entry?.rollNumber || entry?.roll_no || entry?.employeeId || entry?.staffId || '').trim().toUpperCase().replace(/\s+/g,''),
    role: String(entry?.role || 'STUDENT').trim().toUpperCase(),
  }))
  if (normalized.some(row => !row.institutionalId || row.institutionalId.length > 48 || !['STUDENT','FACULTY','PRINCIPAL'].includes(row.role))) return res.status(400).json({ message: 'Every row must contain an institutional ID and a valid STUDENT, FACULTY or PRINCIPAL role.' })
  if (new Set(normalized.map(row => row.institutionalId)).size !== normalized.length) return res.status(400).json({ message: 'The uploaded file contains duplicate institutional IDs.' })
  const result = await withTransaction(async connection => {
    let created = 0
    let updated = 0
    for (const row of normalized) {
      const [existing] = await connection.execute(`SELECT roster_id FROM institutional_roster WHERE institutional_id=? FOR UPDATE`, [row.institutionalId])
      await connection.execute(
        `INSERT INTO institutional_roster (institutional_id,approved_role,is_active,created_by)
         VALUES (?,?,1,?)
         ON DUPLICATE KEY UPDATE approved_role=VALUES(approved_role),is_active=1`,
        [row.institutionalId, row.role, req.user.userId],
      )
      if (existing.length) updated += 1; else created += 1
    }
    await audit(connection, req.user.userId, 'INSTITUTIONAL_ID_REGISTER_IMPORTED', 'INSTITUTIONAL_ROSTER', 'BULK_IMPORT', { rows: normalized.length, created, updated })
    return { created, updated }
  })
  res.json({ importedCount: normalized.length, createdCount: result.created, updatedCount: result.updated, message: `${normalized.length} institutional identifiers are active for self-registration.` })
}))

router.post('/roster', asyncRoute(async (req, res) => {
  const institutionalId = String(req.body?.institutionalId || req.body?.identifier || req.body?.usn || req.body?.rollNumber || req.body?.employeeId || '').trim().toUpperCase().replace(/\s+/g,'')
  const role = String(req.body?.role || 'STUDENT').toUpperCase()
  if (!institutionalId || institutionalId.length > 48) return res.status(400).json({ message: 'Enter a valid institutional ID.' })
  if (!['STUDENT','FACULTY','PRINCIPAL'].includes(role)) return res.status(400).json({ message: 'Choose Student, Faculty or Principal.' })
  const result = await withTransaction(async connection => {
    const [existing] = await connection.execute(`SELECT roster_id FROM institutional_roster WHERE institutional_id=? FOR UPDATE`, [institutionalId])
    await connection.execute(
      `INSERT INTO institutional_roster (institutional_id,approved_role,is_active,created_by)
       VALUES (?,?,1,?)
       ON DUPLICATE KEY UPDATE approved_role=VALUES(approved_role),is_active=1`,
      [institutionalId, role, req.user.userId],
    )
    await audit(connection, req.user.userId, 'INSTITUTIONAL_ID_REGISTERED', 'INSTITUTIONAL_ROSTER', institutionalId, { source: 'ADMIN', role })
    return existing.length ? 'updated' : 'created'
  })
  res.status(201).json({ institutionalId, role, isActive: true, state: result })
}))

router.get('/roster', asyncRoute(async (_req, res) => {
  const rows = await query(
    `SELECT roster_id AS rosterId,institutional_id AS institutionalId,
            approved_role AS role,is_active AS isActive,created_at AS createdAt
     FROM institutional_roster ORDER BY created_at DESC LIMIT 10000`,
  )
  res.json(rows.map(row => ({ ...row, isActive: Boolean(row.isActive), rosterId: Number(row.rosterId) })))
}))

export default router
