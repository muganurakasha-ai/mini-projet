const MSG91_SEND_OTP_URL = 'https://control.msg91.com/api/v5/otp'

const PURPOSE_TEMPLATE_ENV = Object.freeze({
  REGISTER: 'MSG91_REGISTER_OTP_TEMPLATE_ID',
  PASSWORD_RESET: 'MSG91_PASSWORD_RESET_OTP_TEMPLATE_ID',
  PHONE_CHANGE: 'MSG91_PHONE_CHANGE_OTP_TEMPLATE_ID',
})

const configuredValue = (value) => {
  const text = String(value || '').trim()
  return text && !/^(REPLACE_WITH_|CHANGE_ME|YOUR_|PASTE_)/i.test(text) ? text : ''
}

/** Resolve a purpose-specific MSG91 template, falling back to the shared template. */
export function otpTemplateForPurpose(purpose) {
  const purposeKey = PURPOSE_TEMPLATE_ENV[String(purpose || '').toUpperCase()]
  const purposeTemplate = purposeKey ? configuredValue(process.env[purposeKey]) : ''
  return purposeTemplate || configuredValue(process.env.MSG91_OTP_TEMPLATE_ID)
}

/** Real MSG91 OTP delivery is mandatory. A shared template can serve all flows. */
export const smsConfigured = purpose => Boolean(
  configuredValue(process.env.MSG91_AUTH_KEY) &&
  (purpose ? otpTemplateForPurpose(purpose) : configuredValue(process.env.MSG91_OTP_TEMPLATE_ID)),
)

export function normalizePhone(value) {
  const raw = String(value || '').trim().replace(/[\s()-]/g, '')
  if (/^\d{10}$/.test(raw)) return `+91${raw}`
  if (/^\+\d{8,15}$/.test(raw)) return raw
  throw Object.assign(new Error('Enter a valid phone number with country code, e.g. +919876543210.'), { status: 400 })
}

function providerErrorMessage(data) {
  const candidate = data?.message || data?.error || data?.detail
  if (typeof candidate === 'string' && candidate.trim()) return candidate.trim().slice(0, 300)
  if (Array.isArray(candidate)) return candidate.map(item => String(item?.message || item)).join('; ').slice(0, 300)
  return 'MSG91 could not accept the OTP request. Check the Auth Key, OTP template and DLT configuration.'
}

/**
 * ParkWise creates the OTP, stores only its HMAC hash and verifies it locally.
 * MSG91 is used only to deliver that exact OTP using its V5 SendOTP endpoint.
 * Passing the `otp` parameter is supported by MSG91 and keeps the existing
 * MySQL expiry, resend cooldown and attempt-limit controls authoritative.
 */
export async function sendOtpSms(to, code, purpose) {
  const authKey = configuredValue(process.env.MSG91_AUTH_KEY)
  const templateId = otpTemplateForPurpose(purpose)
  if (!authKey || !templateId) {
    throw Object.assign(
      new Error(`SMS OTP is not configured for ${String(purpose || 'this flow').toLowerCase()}. Add MSG91_AUTH_KEY and either MSG91_OTP_TEMPLATE_ID or the matching purpose-specific template ID to server/.env.`),
      { status: 503, code: 'SMS_PROVIDER_NOT_CONFIGURED' },
    )
  }

  const otp = String(code || '')
  if (!/^\d{6}$/.test(otp)) {
    throw Object.assign(new Error('ParkWise requires a six-digit OTP for MSG91 delivery.'), { status: 500, code: 'OTP_FORMAT_INVALID' })
  }

  const expiryMinutes = Number(process.env.OTP_EXPIRY_MINUTES || 5)
  if (!Number.isInteger(expiryMinutes) || expiryMinutes < 1 || expiryMinutes > 10080) {
    throw Object.assign(new Error('OTP_EXPIRY_MINUTES must be a whole number between 1 and 10080.'), { status: 500, code: 'OTP_EXPIRY_INVALID' })
  }

  // MSG91 examples use the international country-code format without a leading '+'.
  const mobile = String(to || '').replace(/^\+/, '')
  if (!/^\d{8,15}$/.test(mobile)) {
    throw Object.assign(new Error('The phone number must be in international format before sending an OTP.'), { status: 400, code: 'PHONE_FORMAT_INVALID' })
  }

  const params = new URLSearchParams({
    template_id: templateId,
    mobile,
    otp,
    otp_length: String(otp.length),
    otp_expiry: String(expiryMinutes),
    realTimeResponse: '1',
  })

  let response
  try {
    response = await fetch(`${MSG91_SEND_OTP_URL}?${params.toString()}`, {
      method: 'POST',
      headers: {
        authkey: authKey,
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({}),
      signal: AbortSignal.timeout(15000),
    })
  } catch (error) {
    throw Object.assign(new Error(`Could not reach MSG91 to send the OTP: ${error.message}`), { status: 502, code: 'SMS_PROVIDER_UNAVAILABLE' })
  }

  const data = await response.json().catch(() => ({}))
  const providerType = String(data?.type || '').toLowerCase()
  if (!response.ok || providerType !== 'success') {
    throw Object.assign(new Error(providerErrorMessage(data)), { status: 502, code: 'SMS_DELIVERY_FAILED' })
  }

  const purposeLabels = {
    REGISTER: 'account registration',
    PASSWORD_RESET: 'password recovery',
    PHONE_CHANGE: 'mobile-number change',
  }
  const purposeLabel = purposeLabels[String(purpose || '').toUpperCase()] || 'account verification'

  return {
    provider: 'MSG91',
    providerMessageId: data.request_id || null,
    status: 'accepted',
    purpose: purposeLabel,
  }
}
