import test from 'node:test'
import assert from 'node:assert/strict'
import { buildLoginLookup } from '../src/services/identity.js'

test('normalizes a ten-digit Indian mobile number for password login', () => {
  const result = buildLoginLookup('98765 43210')
  assert.equal(result.phone, '+919876543210')
  assert.equal(result.username, '98765 43210')
})

test('preserves an international number entered with separators', () => {
  assert.equal(buildLoginLookup('+91 (98765) 43210').phone, '+919876543210')
})

test('keeps roll numbers case-insensitive while retaining the phone lookup value', () => {
  const result = buildLoginLookup('bca-23-101')
  assert.equal(result.institutionalId, 'BCA-23-101')
  assert.equal(result.email, 'bca-23-101')
  assert.equal(result.phone, null)
})
