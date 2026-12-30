import test from 'node:test'
import assert from 'node:assert/strict'
import { makeTemporaryPassword } from '../src/services/security.js'

test('temporary passwords are unique, sufficiently long and URL-safe', () => {
  const first = makeTemporaryPassword()
  const second = makeTemporaryPassword()
  assert.ok(first.length >= 16)
  assert.match(first, /^PW-[A-Za-z0-9_-]+$/)
  assert.notEqual(first, second)
})
