import test from 'node:test'
import assert from 'node:assert/strict'
import { validateRuntimeConfig } from '../src/configValidation.js'

const valid = {
  JWT_SECRET: 'a'.repeat(64),
  MYSQL_HOST: '127.0.0.1',
  MYSQL_PORT: '3306',
  MYSQL_USER: 'root',
  MYSQL_DATABASE: 'parkwise_campus',
  DB_MODE: 'mysql',
  ADMIN_USERNAME: 'campusadmin',
  ADMIN_PASSWORD: 'A-unique-campus-password-2026',
  ADMIN_EMAIL: 'admin@campus.edu',
  ADMIN_NAME: 'Campus Administrator',
  PORT: '4000',
}

test('startup configuration accepts MySQL-only setup without an outbound messaging provider', () => {
  assert.deepEqual(validateRuntimeConfig(valid), { port: 4000 })
})

test('startup configuration rejects missing or placeholder JWT secrets', () => {
  assert.throws(() => validateRuntimeConfig({ ...valid, JWT_SECRET: 'CHANGE_ME_SECRET' }), /JWT_SECRET.*unique random value/)
})

test('startup configuration rejects a short administrator password', () => {
  assert.throws(() => validateRuntimeConfig({ ...valid, ADMIN_PASSWORD: 'short' }), /ADMIN_PASSWORD must be a private password/)
})

test('startup configuration rejects non-MySQL database mode', () => {
  assert.throws(() => validateRuntimeConfig({ ...valid, DB_MODE: 'demo' }), /DB_MODE must be mysql/)
})
