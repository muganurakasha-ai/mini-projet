import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { authApi, getSessionToken, setSessionToken } from '../lib/api'

const AuthContext = createContext(null)
export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(Boolean(getSessionToken()))

  const logout = useCallback(() => {
    setSessionToken(null)
    setUser(null)
  }, [])

  const acceptSession = useCallback(result => {
    setSessionToken(result.token)
    setUser(result.user)
    return result
  }, [])

  const refreshUser = useCallback(async () => {
    if (!getSessionToken()) { setUser(null); setLoading(false); return null }
    try {
      const result = await authApi.me()
      setUser(result.user)
      return result.user
    } catch {
      setSessionToken(null)
      setUser(null)
      return null
    } finally { setLoading(false) }
  }, [])

  useEffect(() => {
    refreshUser()
    const onUnauthorized = () => logout()
    window.addEventListener('parkwise:unauthorized', onUnauthorized)
    return () => window.removeEventListener('parkwise:unauthorized', onUnauthorized)
  }, [refreshUser, logout])

  const value = useMemo(() => ({ user, loading, logout, acceptSession, refreshUser, setUser }), [user, loading, logout, acceptSession, refreshUser])
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
export function useAuth() {
  const value = useContext(AuthContext)
  if (!value) throw new Error('useAuth must be used within AuthProvider')
  return value
}
