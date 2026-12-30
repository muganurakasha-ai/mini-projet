import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { useAuth } from '../../context/AuthContext'

export default function ProtectedRoute({ role }) {
  const { user, loading } = useAuth()
  const location = useLocation()
  if (loading) return <div className="flex min-h-screen items-center justify-center bg-zinc-50"><div className="h-8 w-8 animate-spin rounded-full border-2 border-zinc-200 border-t-zinc-950" /></div>
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname }} />
  if (role === 'ADMIN' && user.role !== 'ADMIN') return <Navigate to="/customer" replace />
  if (role === 'CUSTOMER' && user.role === 'ADMIN') return <Navigate to="/" replace />
  const requiredProfile = user.role === 'ADMIN' ? '/admin-profile' : '/customer/profile'
  if (user.mustChangePassword && location.pathname !== requiredProfile) return <Navigate to={requiredProfile} replace state={{ forcedPasswordChange: true }} />
  return <Outlet />
}
