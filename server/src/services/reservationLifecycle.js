import { query, withTransaction } from '../db.js'

export async function processReservationLifecycle() {
  return withTransaction(async connection => {
    const [policyRows] = await connection.execute(`SELECT rule_key AS ruleKey,rule_value AS ruleValue FROM rule_configs WHERE rule_key IN ('ARRIVAL_GRACE_MINUTES','EXIT_GRACE_MINUTES','CLEARANCE_BUFFER_MINUTES','NO_SHOW_FINE')`)
    const policy = Object.fromEntries(policyRows.map(row => [row.ruleKey, Number(row.ruleValue)]))
    const arrivalGrace = policy.ARRIVAL_GRACE_MINUTES ?? 15
    const exitGrace = policy.EXIT_GRACE_MINUTES ?? 15
    const clearance = policy.CLEARANCE_BUFFER_MINUTES ?? 15
    const noShowFine = policy.NO_SHOW_FINE ?? 0

    const [noShows] = await connection.execute(`SELECT reservation_id AS reservationId,reservation_code AS reservationCode,user_id AS userId,vehicle_id AS vehicleId FROM reservations WHERE status='RESERVED' AND start_time<DATE_SUB(UTC_TIMESTAMP(),INTERVAL ? MINUTE) FOR UPDATE`, [arrivalGrace])
    for (const row of noShows) {
      await connection.execute(`UPDATE reservations SET status='CANCELLED_NO_SHOW',cancelled_at=UTC_TIMESTAMP(),cancellation_reason='Entry grace period expired without check-in' WHERE reservation_id=?`, [row.reservationId])
      if (noShowFine > 0) await connection.execute(`INSERT INTO violations (user_id,vehicle_id,reservation_id,violation_type,fine_amount,payment_status,description,assessed_at) VALUES (?,?,?,'NO_SHOW',?,'UNPAID','Reservation window passed without an entry record.',UTC_TIMESTAMP())`, [row.userId, row.vehicleId, row.reservationId, noShowFine])
      await connection.execute(`INSERT INTO notifications (user_id,title,message,notification_type) VALUES (?,?,?,'WARNING')`, [row.userId, 'Reservation marked as no-show', `${row.reservationCode} expired because no entry was recorded during its arrival window.`])
    }

    // Reservation rights end at the booked end time plus the configured clearance buffer.
    // This is a logical schedule transition; it is not represented as sensor/CCTV proof of physical exit.
    const [closed] = await connection.execute(`SELECT reservation_id AS reservationId,reservation_code AS reservationCode,user_id AS userId FROM reservations WHERE status IN ('OCCUPIED','EXIT_DECLARED') AND end_time<DATE_SUB(UTC_TIMESTAMP(),INTERVAL ? MINUTE) FOR UPDATE`, [exitGrace + clearance])
    for (const row of closed) {
      await connection.execute(`UPDATE reservations SET status='COMPLETED',checkout_time=UTC_TIMESTAMP() WHERE reservation_id=?`, [row.reservationId])
      await connection.execute(`INSERT INTO notifications (user_id,title,message,notification_type) VALUES (?,?,?,'REMINDER')`, [row.userId, 'Parking window closed', `${row.reservationCode} has reached its scheduled end and clearance period. The register has closed the reservation window.`])
    }
    return { noShows: noShows.length, timeClosed: closed.length }
  })
}

export function startReservationLifecycle() {
  const run = () => processReservationLifecycle().then(result => {
    const count = result.noShows + result.timeClosed
    if (count) console.log('[ParkWise lifecycle]', result)
  }).catch(error => console.error('[ParkWise lifecycle]', error.message))
  run()
  const timer = setInterval(run, 60_000)
  timer.unref?.()
  return () => clearInterval(timer)
}
