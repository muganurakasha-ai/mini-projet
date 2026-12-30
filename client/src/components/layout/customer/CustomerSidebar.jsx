import { NavLink, useNavigate } from 'react-router-dom'
import { Bell, CarFront, CircleParking, ClipboardList, Compass, Ticket, LogOut, QrCode, UserRound, Zap } from 'lucide-react'
import { cn, initials } from '../../../lib/utils'
import { useAuth } from '../../../context/AuthContext'

const links = [
  { to: '/customer', label: 'My overview', icon: Compass, end: true },
  { to: '/customer/reserve', label: 'Find a parking bay', icon: CircleParking, primary: true },
  { to: '/customer/reservations', label: 'Reservation history', icon: ClipboardList },
  { to: '/customer/passes', label: 'Pass wallet', icon: QrCode },
  { to: '/customer/vehicles', label: 'Registered vehicles', icon: CarFront },
  { to: '/customer/notifications', label: 'Inbox', icon: Bell },
  { to: '/customer/profile', label: 'Profile & security', icon: UserRound },
]

export default function CustomerSidebar({ open = false, onClose = () => {} }) {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  return <>
    <button type="button" className={cn('nav-scrim customer-nav-scrim', open && 'nav-scrim--visible')} aria-label="Close navigation" onClick={onClose} tabIndex={open ? 0 : -1} />
    <aside className={cn('customer-sidebar', open && 'customer-sidebar--open')} aria-label="Customer navigation">
      <div className="customer-brand">
        <div className="customer-brand__mark"><Zap size={18} fill="currentColor" /></div>
        <div><p className="font-display text-[18px] font-bold tracking-[-.06em]">parkwise<span className="text-zinc-400">.</span></p><p className="text-[9px] uppercase tracking-[.2em] text-zinc-500">Member experience</p></div>
      </div>
      <div className="customer-sidebar__member">
        <div className="customer-sidebar__member-avatar">{initials(user?.fullName)}</div>
        <div className="min-w-0 flex-1"><p className="truncate text-[11px] font-semibold text-zinc-900">{user?.fullName}</p><p className="mt-1 text-[9px] uppercase tracking-[.12em] text-zinc-500">{String(user?.role || 'member').replaceAll('_', ' ')}</p></div>
        <span className="customer-sidebar__verified" title="Signed in account" />
      </div>
      <div className="customer-sidebar__section-label">YOUR PARKING SPACE</div>
      <nav className="customer-sidebar__nav">
        {links.map(item => {
          const Icon = item.icon
          return <NavLink key={item.to} to={item.to} end={item.end} onClick={onClose} className={({ isActive }) => cn('customer-nav-item', isActive && 'customer-nav-item--active', item.primary && 'customer-nav-item--primary')}>
            <span className="customer-nav-item__icon"><Icon size={16} /></span><span className="flex-1">{item.label}</span>
            {item.primary && <span className="customer-nav-item__arrow">↗</span>}
          </NavLink>
        })}
      </nav>
      <div className="customer-sidebar__bottom">
        <div className="customer-sidebar__tip"><div className="flex items-center gap-2"><Ticket size={14} /><span className="text-[10px] font-semibold">Your digital pass</span></div><p className="mt-2 text-[9px] leading-5 text-zinc-500">Keep your current QR credential ready when you reach the campus gate.</p><button type="button" onClick={() => { navigate('/customer/passes'); onClose() }}>Open pass wallet <span>↗</span></button></div>
        <button type="button" className="customer-sidebar__signout" onClick={() => { logout(); navigate('/login', { replace: true }) }}><LogOut size={14} />Sign out</button>
        <p className="customer-sidebar__version">CPSRR · PERSONAL PARKING REGISTER</p>
      </div>
    </aside>
  </>
}
