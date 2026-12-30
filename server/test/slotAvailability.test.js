import test from 'node:test'
import assert from 'node:assert/strict'
import { getCustomerWindowStatus, getWindowConflictStatus } from '../src/services/slotAvailability.js'

test('an overlapping checked-in reservation is displayed as occupied', () => {
  assert.equal(getWindowConflictStatus([{ status: 'OCCUPIED' }]), 'OCCUPIED')
})

test('an exit-declared reservation remains occupied until its scheduled release', () => {
  assert.equal(getWindowConflictStatus([{ status: 'EXIT_DECLARED' }]), 'OCCUPIED')
})

test('an overlapping future booking is displayed as reserved', () => {
  assert.equal(getWindowConflictStatus([{ status: 'RESERVED' }]), 'RESERVED')
})

test('occupied takes precedence if multiple conflicting rows exist', () => {
  assert.equal(getWindowConflictStatus([{ status: 'RESERVED' }, { status: 'OCCUPIED' }]), 'OCCUPIED')
})

test('no overlapping reservation leaves the bay available for the selected window', () => {
  assert.equal(getWindowConflictStatus([]), null)
})


test('a bay occupied now can be available in a later selected window', () => {
  assert.equal(getCustomerWindowStatus({ operationalStatus: 'AVAILABLE', liveStatus: 'OCCUPIED' }, true, null), 'AVAILABLE')
})

test('a bay occupied now remains occupied when no booking window is selected', () => {
  assert.equal(getCustomerWindowStatus({ operationalStatus: 'AVAILABLE', liveStatus: 'OCCUPIED' }, false, null), 'OCCUPIED')
})

test('an occupied conflict in the selected window takes precedence over a priority allocation', () => {
  assert.equal(getCustomerWindowStatus({ operationalStatus: 'AVAILABLE', hasPriorityAssignment: true }, true, 'OCCUPIED'), 'OCCUPIED')
})

test('a priority allocation remains unavailable after its current occupancy ends', () => {
  assert.equal(getCustomerWindowStatus({ operationalStatus: 'AVAILABLE', liveStatus: 'OCCUPIED', hasPriorityAssignment: true }, true, null), 'PRIORITY_RESERVED')
})

test('operationally unavailable bays stay unavailable', () => {
  assert.equal(getCustomerWindowStatus({ operationalStatus: 'MAINTENANCE', liveStatus: 'AVAILABLE' }, true, null), 'MAINTENANCE')
})
