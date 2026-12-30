import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ArrowDown, ArrowUp, CornerDownLeft, Search, X } from 'lucide-react'

const destinations = [
  { group: 'Operations', label: 'Command overview', detail: 'Live campus operating position', path: '/', keywords: 'home dashboard status' },
  { group: 'Operations', label: 'Reservation register', detail: 'Search and review bookings', path: '/reservations', keywords: 'bookings records allocation' },
  { group: 'Operations', label: 'Bay inventory', detail: 'Zones, bays, status and rates', path: '/parking', keywords: 'parking slots inventory maintenance pricing' },
  { group: 'Operations', label: 'Gate terminal', detail: 'Validate a pass and record entry', path: '/gate', keywords: 'qr gate pass entrance checkin' },
  { group: 'Operations', label: 'Operations inbox', detail: 'System and customer notifications', path: '/notifications', keywords: 'alerts notifications messages' },
  { group: 'People & access', label: 'Campus directory', detail: 'Roster, students and visitors', path: '/users', keywords: 'users student visitor roster' },
  { group: 'People & access', label: 'Vehicle permits', detail: 'Review vehicle registration requests', path: '/vehicles', keywords: 'cars bikes permit approval' },
  { group: 'People & access', label: 'Priority assignments', detail: 'Faculty and principal access passes', path: '/priority-access', keywords: 'faculty principal employee id dedicated' },
  { group: 'People & access', label: 'Violations & dues', detail: 'Policy cases and settlement register', path: '/violations', keywords: 'fine penalty overstay no show' },
  { group: 'Policy & insight', label: 'Rule configuration', detail: 'Eligibility and reservation policy', path: '/rules', keywords: 'rule engine policy validation' },
  { group: 'Policy & insight', label: 'Mobility intelligence', detail: 'Utilization and demand analytics', path: '/analytics', keywords: 'chart report analysis' },
  { group: 'Policy & insight', label: 'Audit ledger', detail: 'Append-only activity history', path: '/audit', keywords: 'audit history trace security' },
  { group: 'Account', label: 'Administrator profile', detail: 'Profile and security settings', path: '/admin-profile', keywords: 'password account name' },
]

export default function CommandPalette({ open, onOpenChange }) {
  const [query, setQuery] = useState('')
  const [active, setActive] = useState(0)
  const inputRef = useRef(null)
  const navigate = useNavigate()
  const results = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return destinations
    return destinations.filter(item => `${item.label} ${item.detail} ${item.group} ${item.keywords}`.toLowerCase().includes(q))
  }, [query])

  useEffect(() => {
    if (!open) return
    setQuery('')
    setActive(0)
    const timer = window.setTimeout(() => inputRef.current?.focus(), 30)
    return () => window.clearTimeout(timer)
  }, [open])

  useEffect(() => setActive(value => Math.min(value, Math.max(0, results.length - 1))), [results.length])

  const choose = item => {
    if (!item) return
    navigate(item.path)
    onOpenChange(false)
  }

  const onKeyDown = event => {
    if (event.key === 'ArrowDown') { event.preventDefault(); setActive(value => Math.min(results.length - 1, value + 1)) }
    if (event.key === 'ArrowUp') { event.preventDefault(); setActive(value => Math.max(0, value - 1)) }
    if (event.key === 'Enter') { event.preventDefault(); choose(results[active]) }
    if (event.key === 'Escape') onOpenChange(false)
  }

  if (!open) return null
  return <div className="command-overlay" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) onOpenChange(false) }}>
    <section className="command-panel" role="dialog" aria-modal="true" aria-label="Navigate ParkWise">
      <div className="command-panel__search"><Search size={18} /><input ref={inputRef} value={query} onChange={event => { setQuery(event.target.value); setActive(0) }} onKeyDown={onKeyDown} placeholder="Search pages, tools and records…" aria-label="Search destinations" /><button type="button" onClick={() => onOpenChange(false)} aria-label="Close command menu"><X size={16} /></button></div>
      <div className="command-panel__body">
        <div className="command-panel__label">{query ? `${results.length} matching destinations` : 'Jump to a workspace'}</div>
        {results.length ? results.map((item, index) => <button type="button" key={item.path} onMouseEnter={() => setActive(index)} onClick={() => choose(item)} className={`command-result ${active === index ? 'command-result--active' : ''}`}>
          <span className="command-result__icon">{item.group === 'Operations' ? '01' : item.group === 'People & access' ? '02' : item.group === 'Policy & insight' ? '03' : '04'}</span>
          <span className="min-w-0 flex-1 text-left"><span className="block text-[12px] font-semibold">{item.label}</span><span className="mt-0.5 block truncate text-[10px] text-zinc-500">{item.detail}</span></span>
          <span className="command-result__group">{item.group}</span>
        </button>) : <div className="px-5 py-10 text-center text-xs text-zinc-500">No page matches that search.</div>}
      </div>
      <div className="command-panel__footer"><span><kbd><ArrowUp size={10} /></kbd><kbd><ArrowDown size={10} /></kbd> to navigate</span><span><kbd><CornerDownLeft size={10} /></kbd> to open</span><span>ESC to close</span></div>
    </section>
  </div>
}
