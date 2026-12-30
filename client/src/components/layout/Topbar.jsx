import { useEffect, useMemo, useState } from 'react'
import { Bell, ChevronDown, Command, Menu, Search, UserRound, LogOut } from 'lucide-react'
import { useLocation, useNavigate } from 'react-router-dom'
import { api } from '../../lib/api'
import { initials } from '../../lib/utils'
import { useAuth } from '../../context/AuthContext'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from '../ui/dropdown-menu'
import CommandPalette from './CommandPalette'

const pageTitles = {
  '/': ['Command overview', 'The current operating position across the campus parking register.'],
  '/reservations': ['Reservation register', 'Review reservation passes, entry times and scheduled close-outs.'],
  '/parking': ['Bay inventory', 'Configure zones, role allocations and operating status.'],
  '/gate': ['Gate terminal', 'Validate a reservation code or QR pass and record entry.'],
  '/vehicles': ['Vehicle approvals', 'Approve or reject customer vehicle submissions.'],
  '/users': ['Institutional USN register', 'Maintain the official list of eligible campus identifiers.'],
  '/priority-access': ['Priority assignments', 'Assign existing faculty and principal vehicles to dedicated bays.'],
  '/violations': ['Violations register', 'Review campus parking policy cases.'],
  '/rules': ['Rule configuration', 'Manage the conditions applied to every reservation.'],
  '/analytics': ['Mobility intelligence', 'Understand demand, utilisation and capacity patterns.'],
  '/audit': ['Audit ledger', 'Trace the actions and decisions recorded by ParkWise.'],
  '/admin-profile': ['Administrator profile', 'Manage your account identity and security.'],
  '/notifications': ['Operations inbox', 'Review system activity and customer-facing updates.'],
}

export default function Topbar({ onMenuClick }) {
  const location = useLocation()
  const navigate = useNavigate()
  const { user, logout } = useAuth()
  const [notifications, setNotifications] = useState([])
  const [commandOpen, setCommandOpen] = useState(false)
  const path = location.pathname.startsWith('/reservations/') ? '/reservations' : location.pathname
  const [title, subtitle] = pageTitles[path] || pageTitles['/']
  const today = useMemo(() => new Intl.DateTimeFormat(undefined, { weekday: 'long', day: 'numeric', month: 'short' }).format(new Date()), [])
  const unread = notifications.filter(item => !item.isRead).length

  const loadNotifications = async () => {
    try { setNotifications(await api.notifications()) } catch { /* Keep the navigation usable if notices are offline. */ }
  }
  useEffect(() => { loadNotifications() }, [location.pathname])
  const markAllRead = async () => {
    try {
      await api.readAllNotifications()
      setNotifications(items => items.map(item => ({ ...item, isRead: true })))
    } catch (error) { console.error(error) }
  }

  useEffect(() => {
    const onKey = event => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') { event.preventDefault(); setCommandOpen(true) }
      if (event.key === '/' && !['INPUT', 'TEXTAREA'].includes(document.activeElement?.tagName)) { event.preventDefault(); setCommandOpen(true) }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  return <>
    <header className="admin-topbar">
      <div className="flex min-w-0 items-center gap-3">
        <button type="button" className="topbar-menu-button" onClick={onMenuClick} aria-label="Open navigation"><Menu size={18} /></button>
        <div className="min-w-0"><div className="admin-topbar__date">{today} <span className="mx-1 text-zinc-300">/</span> CAMPUS CONTROL</div><h1 className="admin-topbar__title">{title}</h1><p className="admin-topbar__subtitle">{subtitle}</p></div>
      </div>
      <div className="flex shrink-0 items-center gap-2 sm:gap-3">
        <button type="button" className="command-trigger" onClick={() => setCommandOpen(true)}><Search size={14} /><span>Find a page or tool</span><kbd><Command size={10} /> K</kbd></button>
        <DropdownMenu>
          <DropdownMenuTrigger asChild><button type="button" className="topbar-icon-button relative" title={`${unread} unread notifications`} aria-label="Notifications"><Bell size={16}/>{unread > 0 && <span className="topbar-icon-button__count">{unread > 99 ? '99+' : unread}</span>}</button></DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-[320px] p-0">
            <div className="flex items-center justify-between px-3 py-2"><span className="text-xs font-semibold">Notifications</span><button onClick={markAllRead} disabled={!unread} className="text-[10px] font-medium text-zinc-500 hover:text-zinc-950 disabled:opacity-40">Mark all read</button></div>
            <DropdownMenuSeparator/>
            {notifications.length ? notifications.slice(0,5).map(item=><DropdownMenuItem key={item.notificationId} onSelect={()=>navigate('/notifications')} className="items-start gap-2 px-3 py-2"><span className={`mt-1 h-2 w-2 shrink-0 rounded-full ${item.isRead?'bg-zinc-200':'bg-zinc-950'}`}/><span className="min-w-0"><span className="block truncate text-[11px] font-semibold">{item.title}</span><span className="mt-0.5 line-clamp-2 block text-[10px] text-zinc-500">{item.message}</span></span></DropdownMenuItem>) : <div className="px-3 py-5 text-center text-[10px] text-zinc-400">No notifications yet.</div>}
            <DropdownMenuSeparator/><DropdownMenuItem onSelect={()=>navigate('/notifications')} className="justify-center text-[10px] font-semibold">View all notifications</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
        <DropdownMenu>
          <DropdownMenuTrigger asChild><button className="topbar-user"><span className="topbar-user__avatar">{initials(user?.fullName)}</span><span className="hidden text-left sm:block"><span className="block max-w-32 truncate text-[10px] font-semibold text-zinc-900">{user?.fullName || 'Administrator'}</span><span className="mt-0.5 block text-[9px] text-zinc-500">{user?.role || 'ADMIN'}</span></span><ChevronDown size={13} className="text-zinc-400" /></button></DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="min-w-56"><DropdownMenuLabel><span className="block text-xs">{user?.fullName || 'Administrator'}</span><span className="mt-1 block text-[10px] font-normal text-zinc-500">{user?.email || user?.username}</span></DropdownMenuLabel><DropdownMenuSeparator/><DropdownMenuItem onSelect={() => navigate('/admin-profile')}><UserRound size={14} />Profile & security</DropdownMenuItem><DropdownMenuItem onSelect={() => navigate('/rules')}><Command size={14} />Policy controls</DropdownMenuItem><DropdownMenuSeparator/><DropdownMenuItem onSelect={() => { logout(); navigate('/login', { replace: true }) }} className="text-red-600"><LogOut size={14} />Sign out</DropdownMenuItem></DropdownMenuContent>
        </DropdownMenu>
      </div>
    </header>
    <CommandPalette open={commandOpen} onOpenChange={setCommandOpen} />
  </>
}
