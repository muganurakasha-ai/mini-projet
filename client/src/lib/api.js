const API_BASE = '/api/v1'
const TOKEN_KEY = 'parkwise.session'

export function getSessionToken() { return sessionStorage.getItem(TOKEN_KEY) }
export function setSessionToken(token) { if (token) sessionStorage.setItem(TOKEN_KEY, token); else sessionStorage.removeItem(TOKEN_KEY) }

async function readResponse(response) {
  const raw = await response.text()
  if (!raw) return null
  try { return JSON.parse(raw) } catch {
    return { nonJsonResponse: raw.slice(0, 500) }
  }
}

async function request(base, path, options = {}, authenticated = true) {
  const token = authenticated ? getSessionToken() : null
  const headers = { Accept: 'application/json', 'Content-Type': 'application/json', ...(options.headers || {}) }
  if (token) headers.Authorization = `Bearer ${token}`

  let response
  try {
    response = await fetch(`${base}${path}`, { ...options, headers })
  } catch (cause) {
    const error = new Error('Cannot reach the ParkWise API. Make sure MySQL and the Express server are running, then retry.')
    error.code = 'PARKWISE_API_UNREACHABLE'
    error.cause = cause
    throw error
  }

  const data = response.status === 204 ? null : await readResponse(response)
  if (!response.ok) {
    if (response.status === 401 && authenticated) window.dispatchEvent(new Event('parkwise:unauthorized'))
    let message = data?.message
    if (!message && data?.nonJsonResponse) {
      message = `The API returned a non-JSON error (HTTP ${response.status}). Check the Express terminal for the server-side error.`
    }
    const error = new Error(message || `ParkWise request failed with HTTP ${response.status}. Check the API terminal for details.`)
    error.status = response.status
    error.code = data?.code || 'PARKWISE_HTTP_ERROR'
    error.requestId = data?.requestId || response.headers.get('X-Request-Id') || null
    if (response.status >= 500 && error.requestId && !message?.includes(error.requestId)) {
      error.message = `${error.message} (Request ID: ${error.requestId})`
    }
    error.data = data
    throw error
  }
  if (data?.nonJsonResponse) {
    throw new Error('The ParkWise API returned an unreadable response. Check that the Express API, not the Python engine, is running on port 4000.')
  }
  return data
}

const authRequest = (path, options = {}) => request(`${API_BASE}/auth`, path, options, false)
const adminRequest = (path, options = {}) => request(`${API_BASE}/admin`, path, options, true)
const customerRequest = (path, options = {}) => request(`${API_BASE}/customer`, path, options, true)
const json = (method, payload) => ({ method, body: JSON.stringify(payload) })

export const authApi = {
  login: payload => authRequest('/login', json('POST', payload)),
  register: payload => authRequest('/register', json('POST', payload)),
  requestPasswordReset: payload => authRequest('/forgot-password/request', json('POST', payload)),
  me: () => request(`${API_BASE}/auth`, '/me', {}, true),
  updateProfile: payload => request(`${API_BASE}/auth`, '/profile', json('PUT', payload), true),
  changePassword: payload => request(`${API_BASE}/auth`, '/change-password', json('POST', payload), true),
  updatePhone: payload => request(`${API_BASE}/auth`, '/profile/phone', json('PUT', payload), true),
}

export const api = {
  health: () => request(API_BASE, '/health', {}, false),
  overview: () => adminRequest('/overview'),
  users: () => adminRequest('/users'),
  vehicles: params => adminRequest(`/vehicles?${new URLSearchParams(params || {})}`),
  zones: () => adminRequest('/zones'),
  slots: params => adminRequest(`/slots?${new URLSearchParams(params || {})}`),
  reservations: params => adminRequest(`/reservations?${new URLSearchParams(params || {})}`),
  cancelReservation: (id, reason) => adminRequest(`/reservations/${id}`, json('DELETE', { reason })),
  rules: () => adminRequest('/rules'),
  updateRule: (key, value) => adminRequest(`/rules/${encodeURIComponent(key)}`, json('PUT', { value })),
  violations: () => adminRequest('/violations'),
  settleViolation: (id, paymentStatus = 'PAID') => adminRequest(`/violations/${id}/settle`, json('POST', { paymentStatus })),
  audit: () => adminRequest('/audit'),
  analytics: () => adminRequest('/analytics'),
  recommendations: params => adminRequest(`/recommendations?${new URLSearchParams(params || {})}`),
  gatePending: () => adminRequest('/gate/pending'),
  gateLookup: value => adminRequest('/gate/lookup', json('POST', { value })),
  gateCheckIn: reservationId => adminRequest('/gate/check-in', json('POST', { reservationId })),
  gatePriorityEntry: assignmentId => adminRequest('/gate/priority-entry', json('POST', { assignmentId })),
  updateZoneStatus: (id, isActive) => adminRequest(`/zones/${id}/status`, json('PUT', { isActive })),
  updateSlotStatus: (id, status) => adminRequest(`/slots/${id}/status`, json('PUT', { status })),
  deleteSlot: id => adminRequest(`/slots/${id}`, { method: 'DELETE' }),
  deleteZone: id => adminRequest(`/zones/${id}`, { method: 'DELETE' }),
  createZone: payload => adminRequest('/zones', json('POST', payload)),
  createSlot: payload => adminRequest('/slots', json('POST', payload)),
  approveVehicle: (id, status, validUntil) => adminRequest(`/vehicles/${id}/permit`, json('PUT', { status, validUntil })),
  notifications: () => adminRequest('/notifications'),
  readAllNotifications: () => adminRequest('/notifications/read-all', json('PUT', {})),
  priorityAccess: () => adminRequest('/priority-access'),
  prioritySlots: (role, vehicleType = 'TWO_WHEELER') => adminRequest(`/priority-access/slots?role=${encodeURIComponent(role)}&vehicleType=${encodeURIComponent(vehicleType)}`),
  createPriorityAccess: payload => adminRequest('/priority-access', json('POST', payload)),
  revokePriorityAccess: (id, reason) => adminRequest(`/priority-access/${id}/revoke`, json('PUT', { reason })),
  roster: () => adminRequest('/roster'),
  addRoster: payload => adminRequest('/roster', json('POST', payload)),
  importRoster: entries => adminRequest('/roster/import', json('POST', { entries })),
  visitorRequests: () => adminRequest('/visitor-requests'),
  reviewVisitorRequest: (id, decision, note) => adminRequest(`/visitor-requests/${id}/review`, json('PUT', { decision, note })),
}

export const customerApi = {
  dashboard: () => customerRequest('/dashboard'),
  zones: () => customerRequest('/zones'),
  slots: params => customerRequest(`/slots?${new URLSearchParams(params || {})}`),
  vehicles: () => customerRequest('/vehicles'),
  addVehicle: payload => customerRequest('/vehicles', json('POST', payload)),
  reservations: () => customerRequest('/reservations'),
  createReservation: payload => customerRequest('/reservations', json('POST', payload)),
  evaluateReservation: payload => customerRequest('/reservations/eligibility', json('POST', payload)),
  pass: id => customerRequest(`/reservations/${id}/pass`),
  declareExit: id => customerRequest(`/reservations/${id}/declare-exit`, json('POST', {})),
  priorityPass: () => customerRequest('/priority-pass'),
  notifications: () => customerRequest('/notifications'),
  readNotification: id => customerRequest(`/notifications/${id}/read`, json('PUT', {})),
  readAllNotifications: () => customerRequest('/notifications/read-all', json('PUT', {})),
}

