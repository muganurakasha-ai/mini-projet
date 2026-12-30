import { useEffect, useState } from 'react'
import { Outlet, useLocation, useNavigate } from 'react-router-dom'
import { Bell, ChevronDown, Menu, LogOut, UserRound } from 'lucide-react'
import { toast } from 'sonner'
import CustomerSidebar from './CustomerSidebar'
import { useAuth } from '../../../context/AuthContext'
import { initials } from '../../../lib/utils'
import { customerApi } from '../../../lib/api'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from '../../ui/dropdown-menu'

const titles = {
  '/customer': ['Your parking overview', 'A personal view of your campus parking activity.'],
  '/customer/reserve': ['Find a parking bay', 'Choose a time window; ParkWise checks the rules before allocation.'],
  '/customer/reservations': ['Reservation history', 'Your upcoming, active and completed parking records.'],
  '/customer/passes': ['Pass wallet', 'Your QR credentials for reservation and priority access.'],
  '/customer/vehicles': ['Registered vehicles', 'Manage up to three vehicles linked to your campus identity.'],
  '/customer/notifications': ['Your inbox', 'Reservation decisions, permit updates and campus notices.'],
  '/customer/profile': ['Profile & security', 'Keep your account details and sign-in credentials up to date.'],
}

export default function CustomerLayout() {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [navOpen, setNavOpen] = useState(false)
  const [notifications, setNotifications] = useState([])
  const [title, subtitle] = titles[location.pathname] || titles['/customer']
  const unread = notifications.filter(item => !item.isRead).length
  useEffect(() => { customerApi.notifications().then(setNotifications).catch(() => {}) }, [location.pathname])
  const markAllRead = async () => {
    try { await customerApi.readAllNotifications(); setNotifications(items => items.map(item => ({ ...item, isRead: true }))); toast.success('All notifications marked as read.') }
    catch (error) { toast.error(error.message) }
  }
  return <div className="customer-app min-h-screen text-zinc-950">
    <CustomerSidebar open={navOpen} onClose={() => setNavOpen(false)} />
    <div className="customer-main-shell">
      <header className="customer-topbar">
        <div className="flex min-w-0 items-center gap-3"><button type="button" className="topbar-menu-button customer-menu-button" onClick={() => setNavOpen(true)} aria-label="Open navigation"><Menu size={18} /></button><div className="min-w-0"><p className="customer-topbar__eyebrow">CAMPUS PARKING / MEMBER PORTAL</p><h1 className="customer-topbar__title">{title}</h1><p className="customer-topbar__subtitle">{subtitle}</p></div></div>
        <div className="flex items-center gap-2">
          <DropdownMenu><DropdownMenuTrigger asChild><button type="button" className="topbar-icon-button customer-topbar__inbox relative" aria-label="Open inbox"><Bell size={15}/>{unread>0&&<span className="topbar-icon-button__count">{unread>99?'99+':unread}</span>}</button></DropdownMenuTrigger><DropdownMenuContent align="end" className="w-[310px] p-0"><div className="flex items-center justify-between px-3 py-2"><span className="text-xs font-semibold">Your notifications</span><button className="text-[10px] text-zinc-500 disabled:opacity-40" onClick={markAllRead} disabled={!unread}>Mark all read</button></div><DropdownMenuSeparator/>{notifications.length?notifications.slice(0,5).map(item=><DropdownMenuItem key={item.notificationId} onSelect={()=>navigate('/customer/notifications')} className="items-start gap-2 px-3 py-2"><span className={`mt-1 h-2 w-2 rounded-full ${item.isRead?'bg-zinc-200':'bg-zinc-950'}`}/><span className="min-w-0"><span className="block truncate text-[11px] font-semibold">{item.title}</span><span className="mt-0.5 line-clamp-2 block text-[10px] text-zinc-500">{item.message}</span></span></DropdownMenuItem>):<div className="px-3 py-5 text-center text-[10px] text-zinc-400">You're all caught up.</div>}<DropdownMenuSeparator/><DropdownMenuItem onSelect={()=>navigate('/customer/notifications')} className="justify-center text-[10px] font-semibold">View all</DropdownMenuItem></DropdownMenuContent></DropdownMenu>
          <DropdownMenu><DropdownMenuTrigger asChild><button className="customer-topbar__user"><span className="customer-topbar__avatar">{initials(user?.fullName)}</span><span className="hidden text-left sm:block"><span className="block max-w-36 truncate text-[10px] font-semibold">{user?.fullName}</span><span className="mt-0.5 block text-[9px] text-zinc-500">{user?.role}</span></span><ChevronDown size={13} className="text-zinc-400" /></button></DropdownMenuTrigger><DropdownMenuContent align="end"><DropdownMenuLabel>{user?.email}</DropdownMenuLabel><DropdownMenuItem onSelect={() => navigate('/customer/profile')}><UserRound size={14} />Edit profile</DropdownMenuItem><DropdownMenuSeparator /><DropdownMenuItem onSelect={() => { logout(); navigate('/login', { replace: true }) }}><LogOut size={14} />Sign out</DropdownMenuItem></DropdownMenuContent></DropdownMenu>
        </div>
      </header>
      <main className="customer-main-content mx-auto max-w-[1540px] px-8 py-7"><Outlet /></main>
      <footer className="customer-footer"><span>ParkWise · Campus Parking Register</span><span>Access is governed by campus policy, not by account category alone.</span></footer>
    </div>
  </div>
}
