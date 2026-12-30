import crypto from 'node:crypto'
import { createSeedData } from './seed.js'

export const store = createSeedData()

export function addAudit({ actionType, entityType, entityId = null, verdict = 'INFO', actor = 'System', details = '' }) {
  const previous = store.auditLogs.at(-1)
  const previousHash = previous?.eventHash || 'GENESIS'
  const createdAt = new Date().toISOString()
  const payload = `${previousHash}|${createdAt}|${actionType}|${entityType}|${entityId ?? ''}|${verdict}|${actor}|${details}`
  const eventHash = crypto.createHash('sha256').update(payload).digest('hex')
  const item = {
    auditId: store.counters.auditId++, actionType, entityType, entityId, verdict, actor, details,
    previousHash, eventHash, createdAt,
  }
  store.auditLogs.push(item)
  return item
}

export function getUser(userId) { return store.users.find(item => Number(item.userId) === Number(userId)) }
export function getVehicle(vehicleId) { return store.vehicles.find(item => Number(item.vehicleId) === Number(vehicleId)) }
export function getZone(zoneId) { return store.zones.find(item => Number(item.zoneId) === Number(zoneId)) }
export function getSlot(slotId) { return store.slots.find(item => Number(item.slotId) === Number(slotId)) }

export function listReservations(filters = {}) {
  let rows = [...store.reservations]
  if (filters.status && filters.status !== 'ALL') rows = rows.filter(row => row.status === filters.status)
  if (filters.search) {
    const q = filters.search.toLowerCase()
    rows = rows.filter(row => {
      const user = getUser(row.userId)
      const vehicle = getVehicle(row.vehicleId)
      const slot = getSlot(row.slotId)
      return [row.reservationCode, user?.fullName, vehicle?.registrationNumber, slot?.slotNumber].some(v => String(v || '').toLowerCase().includes(q))
    })
  }
  return rows.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt)).map(enrichReservation)
}

export function enrichReservation(row) {
  const user = getUser(row.userId)
  const vehicle = getVehicle(row.vehicleId)
  const slot = getSlot(row.slotId)
  const zone = slot ? getZone(slot.zoneId) : null
  return { ...row, userName: user?.fullName ?? 'Unknown', role: user?.role ?? '—', registrationNumber: vehicle?.registrationNumber ?? '—', vehicleName: vehicle?.makeModel ?? '—', slotNumber: slot?.slotNumber ?? '—', zoneCode: zone?.zoneCode ?? '—', zoneName: zone?.zoneName ?? '—' }
}

export function reservationContext(input) {
  const user = getUser(input.userId)
  const vehicle = getVehicle(input.vehicleId)
  const slot = getSlot(input.slotId)
  const zone = slot ? getZone(slot.zoneId) : null
  const unpaidFineTotal = store.violations.filter(v => v.userId === Number(input.userId) && v.paymentStatus === 'UNPAID').reduce((sum, v) => sum + Number(v.fineAmount), 0)
  const start = new Date(input.startTime)
  const dateKey = start.toDateString()
  const dailyBookingCount = store.reservations.filter(r => r.userId === Number(input.userId) && r.status !== 'CANCELLED' && new Date(r.startTime).toDateString() === dateKey).length
  const existingReservations = store.reservations.filter(r => r.status === 'RESERVED' || r.status === 'OCCUPIED').map(r => ({ slotId: r.slotId, status: r.status, startTime: r.startTime, endTime: r.endTime }))
  const rules = Object.fromEntries(store.rules.filter(r => r.isActive).map(r => [r.ruleKey, r.ruleValue]))
  return {
    user: user && { userId: user.userId, role: user.role, accountStatus: user.accountStatus, accessibilityApproved: Boolean(user.accessibilityApproved) },
    vehicle: vehicle && { vehicleId: vehicle.vehicleId, userId: vehicle.userId, vehicleType: vehicle.vehicleType, permitStatus: vehicle.permitStatus, permitValidUntil: vehicle.permitValidUntil },
    zone: zone && { zoneId: zone.zoneId, isActive: zone.isActive, allowedRoles: zone.allowedRoles },
    slot: slot && { slotId: slot.slotId, vehicleType: slot.vehicleType, operationalStatus: slot.operationalStatus, isEvCharging: slot.isEvCharging, isAccessible: slot.isAccessible },
    reservation: { startTime: input.startTime, endTime: input.endTime },
    existingReservations, rules, unpaidFineTotal, dailyBookingCount, now: new Date().toISOString(),
  }
}

export function buildOverview() {
  const now = new Date()
  const totalSlots = store.slots.length
  const available = store.slots.filter(s => s.operationalStatus === 'AVAILABLE').length
  const occupied = store.slots.filter(s => s.operationalStatus === 'OCCUPIED').length + store.reservations.filter(r => r.status === 'OCCUPIED').length
  const reserved = store.reservations.filter(r => r.status === 'RESERVED').length
  const maintenance = store.slots.filter(s => s.operationalStatus === 'MAINTENANCE').length
  const activeReservations = store.reservations.filter(r => ['RESERVED', 'OCCUPIED'].includes(r.status)).length
  const today = new Date().toDateString()
  const todayReservations = store.reservations.filter(r => new Date(r.createdAt).toDateString() === today).length
  const pendingViolations = store.violations.filter(v => v.paymentStatus === 'UNPAID').length
  const zones = store.zones.map(zone => {
    const zoneSlots = store.slots.filter(slot => slot.zoneId === zone.zoneId)
    const busy = zoneSlots.filter(slot => slot.operationalStatus === 'OCCUPIED').length + store.reservations.filter(r => getSlot(r.slotId)?.zoneId === zone.zoneId && r.status === 'OCCUPIED').length
    return { ...zone, occupied: busy, available: zoneSlots.filter(slot => slot.operationalStatus === 'AVAILABLE').length, utilization: zoneSlots.length ? Math.round((busy / zoneSlots.length) * 100) : 0 }
  })
  const base = [38, 44, 51, 48, 63, 58, 68]
  const occupancyTrend = base.map((value, index) => ({ day: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'][index], occupancy: Math.min(100, value + ((now.getDate() + index) % 5) * 2), reservations: [42, 48, 53, 46, 61, 50, 67][index] }))
  return {
    stats: { totalSlots, available, occupied, reserved, maintenance, utilization: Math.round(((totalSlots - available - maintenance) / totalSlots) * 100), activeReservations, todayReservations, pendingViolations, activeUsers: store.users.filter(u => u.accountStatus === 'ACTIVE').length },
    zones, occupancyTrend,
    recentReservations: listReservations().slice(0, 5),
    recentActivity: [...store.auditLogs].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt)).slice(0, 5),
  }
}
