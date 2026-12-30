const iso = (date) => date.toISOString()
const now = new Date()
const plus = (hours) => new Date(now.getTime() + hours * 3600000)
const minus = (hours) => new Date(now.getTime() - hours * 3600000)

export function createSeedData() {
  const users = [
    { userId: 1, institutionalId: 'ADMIN-001', fullName: 'Campus Mobility Admin', email: 'admin@parkwise.demo', phone: '+91 90000 00001', role: 'ADMIN', department: 'Administration', accountStatus: 'ACTIVE', accessibilityApproved: false },
    { userId: 2, institutionalId: 'ATT-GATE-01', fullName: 'Rohan Kulkarni', email: 'gate@parkwise.demo', phone: '+91 90000 00002', role: 'ATTENDANT', department: 'Security', accountStatus: 'ACTIVE', accessibilityApproved: false },
    { userId: 3, institutionalId: 'STU-24-0299', fullName: 'Aarav Patil', email: 'aarav@parkwise.demo', phone: '+91 90000 00003', role: 'STUDENT', department: 'Computer Applications', accountStatus: 'ACTIVE', accessibilityApproved: false },
    { userId: 4, institutionalId: 'STU-24-0312', fullName: 'Isha Nair', email: 'isha@parkwise.demo', phone: '+91 90000 00004', role: 'STUDENT', department: 'Computer Applications', accountStatus: 'ACTIVE', accessibilityApproved: false },
    { userId: 5, institutionalId: 'STU-24-0440', fullName: 'Kabir Shah', email: 'kabir@parkwise.demo', phone: '+91 90000 00005', role: 'STUDENT', department: 'Computer Science', accountStatus: 'ACTIVE', accessibilityApproved: false },
    { userId: 6, institutionalId: 'FAC-014', fullName: 'Dr. Meera Rao', email: 'meera@parkwise.demo', phone: '+91 90000 00006', role: 'FACULTY', department: 'Computer Applications', accountStatus: 'ACTIVE', accessibilityApproved: true },
    { userId: 7, institutionalId: 'VIS-2026-08', fullName: 'Nikhil Desai', email: 'nikhil@example.com', phone: '+91 90000 00007', role: 'VISITOR', department: 'Guest', accountStatus: 'ACTIVE', accessibilityApproved: false },
  ]

  const vehicles = [
    { vehicleId: 1, userId: 3, registrationNumber: 'KA25AB1234', vehicleType: 'TWO_WHEELER', makeModel: 'Honda Activa', colour: 'Pearl White', permitStatus: 'ACTIVE', permitValidUntil: '2027-06-30', isPrimary: true },
    { vehicleId: 2, userId: 4, registrationNumber: 'KA25CD4567', vehicleType: 'TWO_WHEELER', makeModel: 'TVS Ntorq', colour: 'Matte Black', permitStatus: 'ACTIVE', permitValidUntil: '2027-06-30', isPrimary: true },
    { vehicleId: 3, userId: 5, registrationNumber: 'KA25EF8899', vehicleType: 'FOUR_WHEELER', makeModel: 'Hyundai i20', colour: 'Silver', permitStatus: 'ACTIVE', permitValidUntil: '2027-03-31', isPrimary: true },
    { vehicleId: 4, userId: 6, registrationNumber: 'KA25GH2200', vehicleType: 'FOUR_WHEELER', makeModel: 'Honda City', colour: 'Grey', permitStatus: 'ACTIVE', permitValidUntil: '2027-12-31', isPrimary: true },
    { vehicleId: 5, userId: 7, registrationNumber: 'KA25JK7711', vehicleType: 'FOUR_WHEELER', makeModel: 'Maruti Baleno', colour: 'Blue', permitStatus: 'ACTIVE', permitValidUntil: '2027-01-31', isPrimary: true },
    { vehicleId: 6, userId: 3, registrationNumber: 'KA25EV0088', vehicleType: 'ELECTRIC_VEHICLE', makeModel: 'Ather 450X', colour: 'Cosmic Black', permitStatus: 'ACTIVE', permitValidUntil: '2027-06-30', isPrimary: false },
  ]

  const zones = [
    { zoneId: 1, zoneCode: 'NORTH', zoneName: 'North Student Deck', description: 'Two-wheeler and compact parking near the north academic block.', allowedRoles: ['STUDENT'], zoneType: 'STUDENT', totalCapacity: 24, isActive: true, mapX: 16, mapY: 24 },
    { zoneId: 2, zoneCode: 'FACULTY', zoneName: 'Faculty Court', description: 'Reserved faculty and staff parking.', allowedRoles: ['FACULTY', 'ADMIN'], zoneType: 'FACULTY', totalCapacity: 12, isActive: true, mapX: 57, mapY: 20 },
    { zoneId: 3, zoneCode: 'VISITOR', zoneName: 'Visitor Plaza', description: 'Short-stay visitor and event parking.', allowedRoles: ['VISITOR', 'ADMIN'], zoneType: 'VISITOR', totalCapacity: 10, isActive: true, mapX: 80, mapY: 56 },
    { zoneId: 4, zoneCode: 'EV-HUB', zoneName: 'EV Charging Hub', description: 'Dedicated electric vehicle bays with charging facilities.', allowedRoles: ['STUDENT', 'FACULTY', 'ADMIN'], zoneType: 'EV', totalCapacity: 8, isActive: true, mapX: 44, mapY: 72 },
    { zoneId: 5, zoneCode: 'ACCESS', zoneName: 'Accessible Access', description: 'Accessible bays located next to the main entrance.', allowedRoles: ['STUDENT', 'FACULTY', 'VISITOR', 'ADMIN'], zoneType: 'ACCESSIBLE', totalCapacity: 6, isActive: true, mapX: 21, mapY: 72 },
  ]

  const slots = []
  let id = 1
  const counts = { NORTH: 24, FACULTY: 12, VISITOR: 10, 'EV-HUB': 8, ACCESS: 6 }
  zones.forEach(zone => {
    for (let n = 1; n <= counts[zone.zoneCode]; n++) {
      const isEv = zone.zoneCode === 'EV-HUB'
      const isAccessible = zone.zoneCode === 'ACCESS'
      let operationalStatus = 'AVAILABLE'
      if (n === 3 || (n === 8 && zone.zoneCode !== 'EV-HUB')) operationalStatus = 'OCCUPIED'
      if (n === 6 && zone.zoneCode === 'EV-HUB') operationalStatus = 'MAINTENANCE'
      slots.push({
        slotId: id++, zoneId: zone.zoneId, zoneCode: zone.zoneCode, zoneName: zone.zoneName,
        slotNumber: `${zone.zoneCode}-${String(n).padStart(2, '0')}`,
        vehicleType: zone.zoneCode === 'NORTH' ? 'TWO_WHEELER' : isEv ? 'ELECTRIC_VEHICLE' : isAccessible ? 'ACCESSIBLE' : 'FOUR_WHEELER',
        operationalStatus, isEvCharging: isEv, isAccessible, isCovered: n % 3 === 0,
        hourlyRate: zone.zoneCode === 'VISITOR' ? 30 : isEv ? 20 : 0,
        distanceMeters: 35 + ((n * 17) % 160),
      })
    }
  })

  const reservations = [
    { reservationId: 1, reservationCode: 'PW-26-A91D', userId: 3, vehicleId: 1, slotId: 1, startTime: iso(plus(.5)), endTime: iso(plus(2.5)), status: 'RESERVED', qrToken: 'demo-token-a91d', checkinTime: null, checkoutTime: null, createdAt: iso(minus(1)) },
    { reservationId: 2, reservationCode: 'PW-26-C4F2', userId: 6, vehicleId: 4, slotId: 25, startTime: iso(plus(1)), endTime: iso(plus(5)), status: 'RESERVED', qrToken: 'demo-token-c4f2', checkinTime: null, checkoutTime: null, createdAt: iso(minus(2)) },
    { reservationId: 3, reservationCode: 'PW-26-D7B8', userId: 4, vehicleId: 2, slotId: 2, startTime: iso(minus(1)), endTime: iso(plus(1)), status: 'OCCUPIED', qrToken: 'demo-token-d7b8', checkinTime: iso(minus(.5)), checkoutTime: null, createdAt: iso(minus(3)) },
    { reservationId: 4, reservationCode: 'PW-26-E2A0', userId: 5, vehicleId: 3, slotId: 37, startTime: iso(minus(4)), endTime: iso(minus(2)), status: 'COMPLETED', qrToken: 'demo-token-e2a0', checkinTime: iso(minus(3.8)), checkoutTime: iso(minus(1.9)), createdAt: iso(minus(7)) },
    { reservationId: 5, reservationCode: 'PW-26-F10C', userId: 7, vehicleId: 5, slotId: 38, startTime: iso(plus(3)), endTime: iso(plus(5)), status: 'RESERVED', qrToken: 'demo-token-f10c', checkinTime: null, checkoutTime: null, createdAt: iso(minus(.25)) },
  ]

  const rules = [
    ['MAX_ADVANCE_BOOKING_HOURS', 'Advance booking window', 'Maximum hours before a reservation may begin.', '48', 'INTEGER', 'TIME'],
    ['PAST_START_TOLERANCE_MINUTES', 'Past-start tolerance', 'Clock-drift allowance for reservation start.', '15', 'INTEGER', 'TIME'],
    ['MAX_DURATION_STUDENT_MINUTES', 'Student session limit', 'Maximum continuous student booking length.', '240', 'INTEGER', 'TIME'],
    ['MAX_DURATION_FACULTY_MINUTES', 'Faculty session limit', 'Maximum continuous faculty booking length.', '600', 'INTEGER', 'TIME'],
    ['MAX_DURATION_VISITOR_MINUTES', 'Visitor session limit', 'Maximum continuous visitor booking length.', '360', 'INTEGER', 'TIME'],
    ['MAX_DAILY_STUDENT_BOOKINGS', 'Student daily quota', 'Maximum student bookings per day.', '1', 'INTEGER', 'ACCESS'],
    ['MAX_DAILY_FACULTY_BOOKINGS', 'Faculty daily quota', 'Maximum faculty bookings per day.', '3', 'INTEGER', 'ACCESS'],
    ['MAX_DAILY_VISITOR_BOOKINGS', 'Visitor daily quota', 'Maximum visitor bookings per day.', '2', 'INTEGER', 'ACCESS'],
    ['MAX_UNPAID_FINE', 'Outstanding fine threshold', 'Maximum unpaid fine total before booking is blocked.', '0', 'DECIMAL', 'FINANCIAL'],
    ['ARRIVAL_GRACE_MINUTES', 'Arrival grace period', 'Minutes after start when check-in is still allowed.', '15', 'INTEGER', 'OPERATIONS'],
    ['EARLY_ARRIVAL_MINUTES', 'Early arrival window', 'Minutes before start when check-in opens.', '30', 'INTEGER', 'OPERATIONS'],
    ['EXIT_GRACE_MINUTES', 'Exit grace period', 'Minutes after reservation end before overstay charges.', '10', 'INTEGER', 'FINANCIAL'],
    ['OVERSTAY_FINE_PER_HOUR', 'Overstay charge', 'Fine per started hour after exit grace.', '50', 'DECIMAL', 'FINANCIAL'],
    ['NO_SHOW_FINE', 'No-show charge', 'Fine assessed for a missed reservation.', '25', 'DECIMAL', 'FINANCIAL'],
    ['ENABLE_DAILY_QUOTA', 'Enable daily quotas', 'Toggle daily reservation limits.', 'true', 'BOOLEAN', 'ACCESS'],
  ].map(([ruleKey, ruleName, description, ruleValue, dataType, category], index) => ({ ruleId: index + 1, ruleKey, ruleName, description, ruleValue, dataType, category, isActive: true }))

  const violations = [
    { violationId: 1, userId: 5, vehicleId: 3, reservationId: 4, violationType: 'OVERSTAY', fineAmount: 100, paymentStatus: 'UNPAID', description: 'Vehicle exited 1 hour beyond the grace window.', assessedAt: iso(minus(20)) },
    { violationId: 2, userId: 4, vehicleId: 2, reservationId: null, violationType: 'UNAUTHORIZED_ZONE', fineAmount: 50, paymentStatus: 'UNPAID', description: 'Vehicle detected in a restricted faculty bay.', assessedAt: iso(minus(32)) },
    { violationId: 3, userId: 7, vehicleId: 5, reservationId: null, violationType: 'NO_SHOW', fineAmount: 25, paymentStatus: 'PAID', description: 'Reservation window elapsed without gate check-in.', assessedAt: iso(minus(90)), settledAt: iso(minus(60)) },
  ]

  const auditLogs = [
    { auditId: 1, actionType: 'SYSTEM_INITIALIZED', entityType: 'SYSTEM', entityId: 'parkwise-v2', verdict: 'INFO', actor: 'System', details: 'Demo environment initialized', createdAt: iso(minus(160)) },
    { auditId: 2, actionType: 'PERMIT_REGISTERED', entityType: 'VEHICLE', entityId: 'KA25AB1234', verdict: 'SUCCESS', actor: 'Campus Mobility Admin', details: 'Student permit created', createdAt: iso(minus(130)) },
    { auditId: 3, actionType: 'RESERVATION_CREATED', entityType: 'RESERVATION', entityId: 'PW-26-A91D', verdict: 'SUCCESS', actor: 'Aarav Patil', details: 'All 10 eligibility checks passed', createdAt: iso(minus(60)) },
    { auditId: 4, actionType: 'CHECK_IN', entityType: 'RESERVATION', entityId: 'PW-26-D7B8', verdict: 'SUCCESS', actor: 'Rohan Kulkarni', details: 'Gate check-in verified', createdAt: iso(minus(30)) },
    { auditId: 5, actionType: 'RULE_EVALUATION', entityType: 'RESERVATION', entityId: 'BLOCKED-DEMO', verdict: 'BLOCKED', actor: 'Isha Nair', details: 'Daily reservation quota exceeded', createdAt: iso(minus(22)) },
  ]

  return {
    users, vehicles, zones, slots, reservations, rules, violations, auditLogs,
    notifications: [
      { notificationId: 1, title: 'Gate check-in received', message: 'Aarav Patil checked in at North Student Deck.', type: 'BOOKING', createdAt: iso(minus(.2)), isRead: false },
      { notificationId: 2, title: 'Permit expiry approaching', message: 'Nikhil Desai’s permit expires in 72 days.', type: 'WARNING', createdAt: iso(minus(2)), isRead: false },
      { notificationId: 3, title: 'Policy update published', message: 'Daily reservation quotas are now configurable by campus role.', type: 'SYSTEM', createdAt: iso(minus(5)), isRead: true },
    ],
    counters: { reservationId: 6, violationId: 4, auditId: 6, notificationId: 4 },
  }
}
