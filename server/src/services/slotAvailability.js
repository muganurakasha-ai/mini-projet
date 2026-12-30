const OCCUPIED_RESERVATION_STATES = new Set(['OCCUPIED', 'EXIT_DECLARED'])

/**
 * Resolve the visual status for a bay during a requested reservation window.
 * An active check-in must remain OCCUPIED even if another conflicting row is
 * a pre-booking; otherwise any conflicting row is represented as RESERVED.
 */
export function getWindowConflictStatus(reservations = []) {
  if (reservations.some(row => OCCUPIED_RESERVATION_STATES.has(String(row.status || '').toUpperCase()))) {
    return 'OCCUPIED'
  }
  return reservations.length ? 'RESERVED' : null
}


/**
 * Resolve the status to display to a customer. If a time window is selected,
 * status is evaluated for that interval rather than blindly reusing the bay's
 * current live status. Priority allocations remain unavailable outside a
 * current occupancy window.
 */
export function getCustomerWindowStatus(slot, hasSelectedWindow = false, conflictStatus = null) {
  const operationalStatus = String(slot.operationalStatus || 'AVAILABLE').toUpperCase()
  if (operationalStatus !== 'AVAILABLE') return operationalStatus
  if (hasSelectedWindow && conflictStatus) return conflictStatus
  if (!hasSelectedWindow && String(slot.liveStatus || '').toUpperCase() === 'OCCUPIED') return 'OCCUPIED'
  if (slot.hasPriorityAssignment || String(slot.liveStatus || '').toUpperCase() === 'PRIORITY_RESERVED') return 'PRIORITY_RESERVED'
  if (!hasSelectedWindow && slot.liveStatus && slot.liveStatus !== 'AVAILABLE') return slot.liveStatus
  return 'AVAILABLE'
}
