import { Navigate, Route, Routes } from 'react-router-dom'
import AppLayout from './components/layout/AppLayout'
import ProtectedRoute from './components/auth/ProtectedRoute'
import Dashboard from './pages/admin/Dashboard'
import Reservations from './pages/admin/Reservations'
import Parking from './pages/admin/Parking'
import Vehicles from './pages/admin/Vehicles'
import Users from './pages/admin/Users'
import Rules from './pages/admin/Rules'
import Gate from './pages/admin/Gate'
import Violations from './pages/admin/Violations'
import Analytics from './pages/admin/Analytics'
import Audit from './pages/admin/Audit'
import Login from './pages/auth/Login'
import Register from './pages/auth/Register'
import ForgotPassword from './pages/auth/ForgotPassword'
import CustomerLayout from './components/layout/customer/CustomerLayout'
import CustomerHome from './pages/customer/CustomerHome'
import CustomerReserve from './pages/customer/CustomerReserve'
import CustomerReservations from './pages/customer/CustomerReservations'
import CustomerPasses from './pages/customer/CustomerPasses'
import CustomerVehicles from './pages/customer/CustomerVehicles'
import CustomerNotifications from './pages/customer/CustomerNotifications'
import Profile from './pages/shared/Profile'
import PriorityAccess from './pages/admin/PriorityAccess'
import Notifications from './pages/admin/Notifications'
import { useAuth } from './context/AuthContext'

function HomeRedirect() {
  const { user, loading } = useAuth()
  if (loading) return <div className="min-h-screen bg-zinc-50"/>
  if (!user) return <Navigate to="/login" replace/>
  return <Navigate to={user.role === 'ADMIN' ? '/' : '/customer'} replace/>
}

export default function App() {
  return <Routes>
    <Route path="/login" element={<Login/>}/>
    <Route path="/register" element={<Register/>}/>
    <Route path="/forgot-password" element={<ForgotPassword/>}/>
    <Route element={<ProtectedRoute role="ADMIN"/>}><Route element={<AppLayout/>}>
      <Route index element={<Dashboard/>}/>
      <Route path="reservations" element={<Reservations/>}/>
      <Route path="parking" element={<Parking/>}/>
      <Route path="gate" element={<Gate/>}/>
      <Route path="vehicles" element={<Vehicles/>}/>
      <Route path="users" element={<Users/>}/>
      <Route path="priority-access" element={<PriorityAccess/>}/>
      <Route path="notifications" element={<Notifications/>}/>
      <Route path="violations" element={<Violations/>}/>
      <Route path="rules" element={<Rules/>}/>
      <Route path="analytics" element={<Analytics/>}/>
      <Route path="audit" element={<Audit/>}/>
      <Route path="admin-profile" element={<Profile admin/>}/>
    </Route></Route>
    <Route element={<ProtectedRoute role="CUSTOMER"/>}><Route path="/customer" element={<CustomerLayout/>}>
      <Route index element={<CustomerHome/>}/>
      <Route path="reserve" element={<CustomerReserve/>}/>
      <Route path="reservations" element={<CustomerReservations/>}/>
      <Route path="passes" element={<CustomerPasses/>}/>
      <Route path="vehicles" element={<CustomerVehicles/>}/>
      <Route path="notifications" element={<CustomerNotifications/>}/>
      <Route path="profile" element={<Profile/>}/>
    </Route></Route>
    <Route path="*" element={<HomeRedirect/>}/>
  </Routes>
}
