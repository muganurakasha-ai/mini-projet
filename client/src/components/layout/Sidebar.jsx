import { useMemo, useState } from 'react'
import { NavLink, useLocation, useNavigate } from 'react-router-dom'
import {
  Activity, Archive, ArrowUpRight, BarChart3, Bell, Building2, CarFront,
  ChevronDown, CircleParking, ClipboardList, FileClock, Gauge, LogOut,
  MapPinned, Search, Settings2, ShieldCheck, Users, WalletCards, Zap,
} from 'lucide-react'
import { cn, initials } from '../../lib/utils'
import { useAuth } from '../../context/AuthContext'

const groups = [
  {
    label: 'Operations',
    items: [
      { to: '/', label: 'Command overview', icon: Gauge, end: true },
      { to: '/reservations', label: 'Reservation register', icon: ClipboardList },
      { to: '/parking', label: 'Bay inventory', icon: MapPinned },
      { to: '/gate', label: 'Gate terminal', icon: CircleParking, tone: 'terminal' },
      { to: '/notifications', label: 'Operations inbox', icon: Bell },
    ],
  },
  {
    label: 'People & access',
    items: [
      { to: '/users', label: 'Campus directory', icon: Users },
      { to: '/vehicles', label: 'Vehicle permits', icon: CarFront },
      { to: '/priority-access', label: 'Priority assignments', icon: ShieldCheck },
      { to: '/violations', label: 'Violations & dues', icon: WalletCards },
    ],
  },
  {
    label: 'Policy & insight',
    items: [
      { to: '/rules', label: 'Rule configuration', icon: Settings2 },
      { to: '/analytics', label: 'Mobility intelligence', icon: BarChart3 },
      { to: '/audit', label: 'Audit ledger', icon: FileClock },
    ],
  },
]

export default function Sidebar({ open = false, onClose = () => {} }) {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [filter, setFilter] = useState('')
  const visibleGroups = useMemo(() => groups.map(group => ({
    ...group,
    items: group.items.filter(item => `${item.label} ${group.label}`.toLowerCase().includes(filter.toLowerCase())),
  })).filter(group => group.items.length), [filter])

  const handleNavigate = () => onClose()

  return <>
    <button
      type="button"
      className={cn('nav-scrim', open && 'nav-scrim--visible')}
      aria-label="Close navigation"
      onClick={onClose}
      tabIndex={open ? 0 : -1}
    />
    <aside className={cn('admin-sidebar', open && 'admin-sidebar--open')} aria-label="Administrator navigation">
      <div className="admin-brand">
        <div className="admin-brand__mark"><Zap size={19} fill="currentColor" strokeWidth={2.4} /></div>
        <div className="min-w-0 flex-1">
          <p className="font-display text-[18px] font-bold tracking-[-.06em]">parkwise<span className="text-zinc-500">.</span></p>
          <p className="admin-brand__caption">Campus operations suite</p>
        </div>
        <span className="admin-brand__edition">OPS</span>
      </div>

      <div className="admin-sidebar__identity">
        <div className="admin-sidebar__identity-icon"><Building2 size={16} /></div>
        <div className="min-w-0 flex-1">
          <p className="truncate text-[11px] font-semibold text-white">Campus mobility office</p>
          <p className="mt-0.5 text-[9px] text-zinc-500">Rule-checked records register</p>
        </div>
        <span className="admin-sidebar__pulse" title="Workspace active" />
      </div>

      <div className="admin-sidebar__search-wrap">
        <Search size={14} />
        <input
          value={filter}
          onChange={event => setFilter(event.target.value)}
          placeholder="Filter navigation"
          aria-label="Filter navigation"
        />
        <kbd>/</kbd>
      </div>

      <div className="admin-sidebar__nav">
        {visibleGroups.map(group => <section key={group.label} className="admin-nav-group">
          <div className="admin-nav-group__heading">
            <span>{group.label}</span>
            <span className="admin-nav-group__line" />
          </div>
          <nav className="space-y-1">
            {group.items.map(item => {
              const Icon = item.icon
              const active = location.pathname === item.to || (item.to !== '/' && location.pathname.startsWith(`${item.to}/`))
              return <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                onClick={handleNavigate}
                className={({ isActive }) => cn('admin-nav-item', isActive && 'admin-nav-item--active', item.tone === 'terminal' && 'admin-nav-item--terminal')}
              >
                <span className="admin-nav-item__icon"><Icon size={16} strokeWidth={1.85} /></span>
                <span className="min-w-0 flex-1 truncate">{item.label}</span>
                {active && <span className="admin-nav-item__active-dot" />}
              </NavLink>
            })}
          </nav>
        </section>)}
        {!visibleGroups.length && <div className="px-3 py-8 text-center text-[10px] text-zinc-500">No matching destination.</div>}
      </div>

      <div className="admin-sidebar__bottom">
        <button type="button" onClick={() => { navigate('/parking'); handleNavigate() }} className="admin-sidebar__action">
          <span className="admin-sidebar__action-mark"><MapPinned size={15} /></span>
          <span className="min-w-0 flex-1 text-left"><span className="block text-[10px] font-semibold">Configure campus</span><span className="mt-0.5 block text-[9px] text-zinc-500">Zones, capacities and bay status</span></span>
          <ArrowUpRight size={14} className="text-zinc-500" />
        </button>
        <button type="button" onClick={() => { navigate('/admin-profile'); handleNavigate() }} className="admin-sidebar__account">
          <span className="admin-sidebar__avatar">{initials(user?.fullName)}</span>
          <span className="min-w-0 flex-1 text-left"><span className="block truncate text-[10px] font-semibold text-white">{user?.fullName || 'Administrator'}</span><span className="mt-0.5 block truncate text-[9px] text-zinc-500">{user?.username || user?.email || 'Account settings'}</span></span>
          <ChevronDown size={13} className="-rotate-90 text-zinc-500" />
        </button>
        <div className="admin-sidebar__bottom-row">
          <span><Activity size={11} /> Admin workspace</span>
          <button type="button" title="Sign out" onClick={() => { logout(); navigate('/login', { replace: true }) }}><LogOut size={13} /> Sign out</button>
        </div>
      </div>
    </aside>
  </>
}
