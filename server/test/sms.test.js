import test from 'node:test'
import assert from 'node:assert/strict'
import { smsConfigured, normalizePhone, sendOtpSms, otpTemplateForPurpose } from '../src/services/sms.js'

const originalEnv = {
  MSG91_AUTH_KEY: process.env.MSG91_AUTH_KEY,
  MSG91_OTP_TEMPLATE_ID: process.env.MSG91_OTP_TEMPLATE_ID,
  MSG91_REGISTER_OTP_TEMPLATE_ID: process.env.MSG91_REGISTER_OTP_TEMPLATE_ID,
  MSG91_PASSWORD_RESET_OTP_TEMPLATE_ID: process.env.MSG91_PASSWORD_RESET_OTP_TEMPLATE_ID,
  MSG91_PHONE_CHANGE_OTP_TEMPLATE_ID: process.env.MSG91_PHONE_CHANGE_OTP_TEMPLATE_ID,
  OTP_EXPIRY_MINUTES: process.env.OTP_EXPIRY_MINUTES,
}
const originalFetch = globalThis.fetch

test('MSG91 configuration requires both an auth key and OTP template ID', () => {
  process.env.MSG91_AUTH_KEY = 'test-auth-key'
  delete process.env.MSG91_OTP_TEMPLATE_ID
  assert.equal(smsConfigured(), false)
  process.env.MSG91_OTP_TEMPLATE_ID = 'test-template-id'
  assert.equal(smsConfigured(), true)
  assert.equal(smsConfigured('REGISTER'), true)
  assert.equal(smsConfigured('PASSWORD_RESET'), true)
  assert.equal(smsConfigured('PHONE_CHANGE'), true)
})

test('uses purpose-specific templates when configured and otherwise falls back to the shared template', () => {
  process.env.MSG91_OTP_TEMPLATE_ID = 'shared-template'
  process.env.MSG91_REGISTER_OTP_TEMPLATE_ID = 'register-template'
  delete process.env.MSG91_PASSWORD_RESET_OTP_TEMPLATE_ID
  assert.equal(otpTemplateForPurpose('REGISTER'), 'register-template')
  assert.equal(otpTemplateForPurpose('PASSWORD_RESET'), 'shared-template')
  assert.equal(smsConfigured('PASSWORD_RESET'), true)
})

test('can use three purpose-specific templates without a shared template', () => {
  process.env.MSG91_AUTH_KEY = 'test-auth-key'
  delete process.env.MSG91_OTP_TEMPLATE_ID
  process.env.MSG91_REGISTER_OTP_TEMPLATE_ID = 'register-only'
  process.env.MSG91_PASSWORD_RESET_OTP_TEMPLATE_ID = 'reset-only'
  process.env.MSG91_PHONE_CHANGE_OTP_TEMPLATE_ID = 'phone-only'
  assert.equal(smsConfigured(), false)
  assert.equal(smsConfigured('REGISTER'), true)
  assert.equal(smsConfigured('PASSWORD_RESET'), true)
  assert.equal(smsConfigured('PHONE_CHANGE'), true)
})

test('normalizes a 10-digit Indian number to international format', () => {
  assert.equal(normalizePhone('98765 43210'), '+919876543210')
  assert.equal(normalizePhone('+919876543210'), '+919876543210')
  assert.throws(() => normalizePhone('12345'), /valid phone number/)
})

test('sends the locally generated six-digit OTP through MSG91 V5', async () => {
  delete process.env.MSG91_REGISTER_OTP_TEMPLATE_ID
  process.env.MSG91_AUTH_KEY = 'test-auth-key'
  process.env.MSG91_OTP_TEMPLATE_ID = 'test-template-id'
  process.env.OTP_EXPIRY_MINUTES = '5'
  let captured
  globalThis.fetch = async (url, options) => {
    captured = { url: String(url), options }
    return new Response(JSON.stringify({ request_id: 'msg91-request-123', type: 'success' }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    })
  }

  const result = await sendOtpSms('+919876543210', '012345', 'REGISTER')
  const url = new URL(captured.url)
  assert.equal(url.origin + url.pathname, 'https://control.msg91.com/api/v5/otp')
  assert.equal(url.searchParams.get('template_id'), 'test-template-id')
  assert.equal(url.searchParams.get('mobile'), '919876543210')
  assert.equal(url.searchParams.get('otp'), '012345')
  assert.equal(url.searchParams.get('otp_length'), '6')
  assert.equal(url.searchParams.get('otp_expiry'), '5')
  assert.equal(captured.options.method, 'POST')
  assert.equal(captured.options.headers.authkey, 'test-auth-key')
  assert.equal(result.provider, 'MSG91')
  assert.equal(result.providerMessageId, 'msg91-request-123')
  assert.equal(result.status, 'accepted')
})

test('sends through the purpose-specific template when one is configured', async () => {
  process.env.MSG91_AUTH_KEY = 'test-auth-key'
  process.env.MSG91_OTP_TEMPLATE_ID = 'shared-template'
  process.env.MSG91_PASSWORD_RESET_OTP_TEMPLATE_ID = 'reset-purpose-template'
  let requestedUrl = ''
  globalThis.fetch = async url => {
    requestedUrl = String(url)
    return new Response(JSON.stringify({ request_id: 'msg91-reset-123', type: 'success' }), { status: 200 })
  }
  await sendOtpSms('+919876543210', '654321', 'PASSWORD_RESET')
  assert.equal(new URL(requestedUrl).searchParams.get('template_id'), 'reset-purpose-template')
})

test('rejects MSG91 provider errors even when HTTP status is 200', async () => {
  process.env.MSG91_AUTH_KEY = 'test-auth-key'
  process.env.MSG91_OTP_TEMPLATE_ID = 'test-template-id'
  globalThis.fetch = async () => new Response(JSON.stringify({ type: 'error', message: 'Invalid template ID' }), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  })
  await assert.rejects(() => sendOtpSms('+919876543210', '012345', 'REGISTER'), /Invalid template ID/)
})

test.after(() => {
  globalThis.fetch = originalFetch
  for (const [key, value] of Object.entries(originalEnv)) {
    if (value === undefined) delete process.env[key]
    else process.env[key] = value
  }
})
