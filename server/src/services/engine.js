const ENGINE_URL = process.env.PYTHON_ENGINE_URL || 'http://127.0.0.1:5001'

export async function evaluateWithPython(payload) {
  try {
    const response = await fetch(`${ENGINE_URL}/evaluate`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload),
      signal: AbortSignal.timeout(6000),
    })
    if (!response.ok) throw new Error(`Python engine returned HTTP ${response.status}`)
    return await response.json()
  } catch (error) {
    const wrapped = new Error(`Eligibility engine is unavailable (${error.message}). Start the Python service and retry.`)
    wrapped.status = 503
    throw wrapped
  }
}

export async function rankWithPython(slots, preferences = {}) {
  try {
    const response = await fetch(`${ENGINE_URL}/rank`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ slots, preferences }),
      signal: AbortSignal.timeout(6000),
    })
    if (!response.ok) throw new Error(`Python engine returned HTTP ${response.status}`)
    return (await response.json()).items || []
  } catch (error) {
    const wrapped = new Error(`Slot ranking service is unavailable (${error.message}). Start the Python service and retry.`)
    wrapped.status = 503
    throw wrapped
  }
}
