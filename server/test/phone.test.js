import test from 'node:test'
import assert from 'node:assert/strict'
import { normalizePhone } from '../src/services/phone.js'

test('normalizes a ten-digit Indian contact number', () => {
  assert.equal(normalizePhone('98765 43210'), '+919876543210')
})

test('preserves international contact numbers in canonical format', () => {
  assert.equal(normalizePhone('+1 (202) 555-0199'), '+12025550199')
})

test('rejects incomplete contact numbers', () => {
  assert.throws(() => normalizePhone('12345'), /valid contact number/)
})
