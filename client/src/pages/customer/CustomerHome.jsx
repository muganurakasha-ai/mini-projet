import { useEffect, useState } from 'react'
import { ArrowRight, CalendarClock, CarFront, CircleParking, Clock3, ShieldCheck, Ticket, Wallet } from 'lucide-react'
import { Link } from 'react-router-dom'
import { toast } from 'sonner'
import { customerApi } from '../../lib/api'
import { useAuth } from '../../context/AuthContext'
import { formatDate, formatTime, titleCase } from '../../lib/utils'
import PageHeading from '../../components/shared/PageHeading'
import StatCard from '../../components/dashboard/StatCard'
import { Badge, StatusBadge } from '../../components/ui/badge'
import { Button } from '../../components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../../components/ui/card'
import { EmptyState } from '../../components/ui/empty-state'

export default function CustomerHome() {
  const { user } = useAuth()
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [riderLook, setRiderLook] = useState({ x: 0, y: 0 })
  useEffect(() => { customerApi.dashboard().then(setData).catch(error => toast.error(error.message)).finally(() => setLoading(false)) }, [])
  const firstName = user?.fullName?.split(' ')[0] || 'there'
  const recentTwoDays = (data?.recentReservations || []).filter(item => new Date(item.startTime).getTime() >= Date.now() - 2 * 24 * 60 * 60 * 1000).slice(0,5)
  const current = data?.currentReservation
  return <div className="animate-fade-up customer-page customer-page--home">
    <section className="customer-hero-rider relative mb-6 overflow-hidden rounded-2xl bg-zinc-950 p-7 text-white sm:p-9" onPointerMove={event => { const rect = event.currentTarget.getBoundingClientRect(); setRiderLook({ x: Math.max(-1, Math.min(1, ((event.clientX - rect.left) / rect.width - .5) * 2)), y: Math.max(-1, Math.min(1, ((event.clientY - rect.top) / rect.height - .5) * 2)) }) }}>
      <div className="rider-peek" aria-hidden="true" style={{ '--look-x': `${riderLook.x * 4}px`, '--look-y': `${riderLook.y * 3}px` }}><div className="rider-peek__helmet"><span className="rider-peek__visor"/><span className="rider-peek__eye rider-peek__eye--left"/><span className="rider-peek__eye rider-peek__eye--right"/></div><div className="rider-peek__wall"/></div>
      <div className="absolute -right-12 -top-24 h-72 w-72 rounded-full border border-white/10"/><div className="absolute -right-2 -top-14 h-52 w-52 rounded-full border border-white/10"/>
      <div className="relative max-w-2xl"><Badge variant="outline" className="border-white/20 bg-white/[.06] text-zinc-300">{titleCase(user?.role || 'Campus member')} account</Badge><p className="mt-5 text-[10px] font-semibold uppercase tracking-[.2em] text-zinc-500">Your campus mobility workspace</p><h2 className="mt-2 font-display text-3xl font-semibold tracking-[-.045em] sm:text-4xl">Good to see you, {firstName}.</h2><p className="mt-3 max-w-lg text-xs leading-6 text-zinc-400">Find a suitable bay, keep your vehicle details up to date and access your digital parking passes from one place.</p><div className="mt-6 flex flex-wrap gap-2"><Button asChild className="bg-white text-zinc-950 hover:bg-zinc-200"><Link to="/customer/reserve">Reserve a parking bay <ArrowRight size={14}/></Link></Button><Button asChild variant="outline" className="border-white/20 bg-transparent text-white hover:bg-white/10"><Link to="/customer/passes">View digital passes <Ticket size={14}/></Link></Button></div></div>
    </section>
    <div className="mb-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      <StatCard label="Active reservations" value={loading?'—':data?.stats?.activeReservations ?? 0} detail="Current and upcoming bookings" icon={CalendarClock}/>
      <StatCard label="Approved vehicles" value={loading?'—':data?.stats?.activeVehicles ?? 0} detail={`${data?.totalVehicles ?? 0} registered total`} icon={CarFront}/>
      <StatCard label="Today's bookings" value={loading?'—':data?.stats?.todayReservations ?? 0} detail="Reservations created today" icon={CircleParking}/>
      <StatCard label="Open violations" value={loading?'—':data?.stats?.unpaidViolations ?? 0} detail="Unpaid campus violation cases" icon={Wallet} accent/>
    </div>
    <div className="grid gap-4 xl:grid-cols-[1.25fr_.75fr]">
      <Card><CardHeader className="flex-row items-center justify-between"><div><CardTitle>Current parking record</CardTitle><CardDescription>Your active or next reservation.</CardDescription></div><Badge variant="outline">REGISTER</Badge></CardHeader><CardContent>{current ? <div className="rounded-xl border border-zinc-200 p-5"><div className="flex flex-wrap items-start justify-between gap-3"><div><p className="font-mono text-xs font-bold tracking-wide">{current.reservationCode}</p><p className="mt-1 text-[10px] text-zinc-400">{current.registrationNumber}</p></div><StatusBadge status={current.status}/></div><div className="mt-5 grid gap-4 border-t border-zinc-100 pt-4 sm:grid-cols-3"><div><p className="text-[9px] uppercase tracking-wider text-zinc-400">Parking bay</p><p className="mt-1 text-sm font-semibold">{current.slotNumber}</p><p className="text-[10px] text-zinc-500">{current.zoneName}</p></div><div><p className="text-[9px] uppercase tracking-wider text-zinc-400">Date</p><p className="mt-1 text-sm font-semibold">{formatDate(current.startTime)}</p><p className="text-[10px] text-zinc-500">{formatTime(current.startTime)} – {formatTime(current.endTime)}</p></div><div><p className="text-[9px] uppercase tracking-wider text-zinc-400">Vehicle</p><p className="mt-1 text-sm font-semibold">{current.registrationNumber}</p><p className="text-[10px] text-zinc-500">{current.vehicleName}</p></div></div><div className="mt-4 flex justify-end"><Button asChild variant="outline" size="sm"><Link to="/customer/reservations">View reservation <ArrowRight size={13}/></Link></Button></div></div> : <EmptyState title="No active reservation" description="When you reserve a bay, your current parking record appears here." action={<Button asChild size="sm"><Link to="/customer/reserve">Find a parking bay</Link></Button>}/>}</CardContent></Card>
      <Card><CardHeader><CardTitle>Before you park</CardTitle><CardDescription>A few things that keep the register accurate.</CardDescription></CardHeader><CardContent className="space-y-4">{[[ShieldCheck,'Verified vehicle','Only vehicles with an approved campus permit can be booked.'],[Clock3,'Respect your time window','Reservations close after the configured end time and clearance buffer.'],[Ticket,'Keep your pass ready','Show the current QR pass at the entry terminal.']].map(([Icon,title,desc])=><div key={title} className="flex gap-3"><div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-zinc-100 text-zinc-700"><Icon size={16}/></div><div><p className="text-xs font-semibold">{title}</p><p className="mt-1 text-[10px] leading-relaxed text-zinc-500">{desc}</p></div></div>)}</CardContent></Card>
    </div>
    <Card className="mt-4"><CardHeader className="flex-row items-center justify-between"><div><CardTitle>Recent reservations</CardTitle><CardDescription>Your latest reservation activity.</CardDescription></div><Button asChild size="sm" variant="ghost"><Link to="/customer/reservations">View all <ArrowRight size={13}/></Link></Button></CardHeader><CardContent className="space-y-2">{recentTwoDays.map(item=><div key={item.reservationId} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-zinc-100 px-4 py-3"><div><p className="font-mono text-[11px] font-semibold">{item.reservationCode}</p><p className="mt-1 text-[10px] text-zinc-400">{item.slotNumber} · {formatDate(item.startTime)} · {formatTime(item.startTime)}</p></div><StatusBadge status={item.status}/></div>)}{!recentTwoDays.length&&<EmptyState title="Your reservation history is empty"/>}</CardContent></Card>
  </div>
}
