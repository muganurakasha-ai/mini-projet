import { useEffect, useState } from 'react'
import { QRCodeSVG } from 'qrcode.react'
import { Download, IdCard, ShieldCheck } from 'lucide-react'
import { toast } from 'sonner'
import { customerApi } from '../../lib/api'
import { downloadQrSvg, formatDate, formatTime, titleCase } from '../../lib/utils'
import PageHeading from '../../components/shared/PageHeading'
import { Badge, StatusBadge } from '../../components/ui/badge'
import { Button } from '../../components/ui/button'
import { Card, CardContent } from '../../components/ui/card'

export default function CustomerPasses() {
  const [reservations, setReservations] = useState([])
  const [priority, setPriority] = useState(null)
  const [loading, setLoading] = useState(true)
  useEffect(() => {
    Promise.all([customerApi.reservations(), customerApi.priorityPass()]).then(([r,p]) => { setReservations(r.filter(x => x.qrToken && ['RESERVED','OCCUPIED','EXIT_DECLARED'].includes(x.status))); setPriority(p) }).catch(e => toast.error(e.message)).finally(() => setLoading(false))
  }, [])
  const download = id => { try { downloadQrSvg(id, `ParkWise-${id.replaceAll('qr-', '')}.svg`); toast.success('QR pass downloaded.') } catch (error) { toast.error(error.message) } }
  return <div className="animate-fade-up customer-page customer-page--passes">
    <PageHeading eyebrow="CUSTOMER / CREDENTIALS" title="Digital parking passes" description="Present the active QR credential at the campus entrance. A QR pass authorises entry; it does not verify physical exit." actions={<Badge variant="dark">DIGITAL PASS WALLET</Badge>}/>
    {loading ? <Card className="p-8 text-center text-sm text-zinc-400">Loading pass wallet…</Card> : <div className="grid gap-4 xl:grid-cols-2">
      {priority && <Card className="overflow-hidden border-zinc-900"><div className="flex items-center justify-between bg-zinc-950 px-5 py-3 text-white"><div className="flex items-center gap-2"><ShieldCheck size={15}/><span className="text-[10px] font-semibold uppercase tracking-wider">Dedicated priority credential</span></div><Badge variant="dark" className="border-white/20 bg-white/10 text-white">{titleCase(priority.role)}</Badge></div><CardContent className="grid gap-5 p-5 sm:grid-cols-[150px_1fr] sm:items-center"><div className="rounded-2xl border border-zinc-200 bg-white p-3"><QRCodeSVG id="qr-priority" value={priority.qrToken} size={124} includeMargin/></div><div><p className="font-mono text-sm font-bold">{priority.accessCode}</p><p className="mt-2 text-sm font-semibold">{priority.slotNumber} · {priority.zoneName}</p><p className="mt-1 text-[10px] text-zinc-500">{priority.registrationNumber} · {priority.makeModel}</p><p className="mt-3 text-[10px] leading-5 text-zinc-500">This bay is assigned by campus administration. Present this credential for direct priority entry; it is not an ordinary time-slot reservation.</p><Button size="sm" variant="outline" className="mt-3" onClick={() => download("qr-priority")}><Download size={13}/>Save pass</Button></div></CardContent></Card>}
      {reservations.map(row => <Card key={row.reservationId} className="overflow-hidden"><div className="flex items-center justify-between border-b border-zinc-100 px-5 py-3"><div className="flex items-center gap-2"><IdCard size={15} className="text-zinc-500"/><span className="text-[10px] font-semibold uppercase tracking-wider">Reservation pass</span></div><StatusBadge status={row.status}/></div><CardContent className="grid gap-5 p-5 sm:grid-cols-[150px_1fr] sm:items-center"><div className="rounded-2xl border border-zinc-200 bg-white p-3"><QRCodeSVG id={`qr-reservation-${row.reservationId}`} value={row.qrToken} size={124} includeMargin/></div><div><p className="font-mono text-sm font-bold">{row.reservationCode}</p><p className="mt-2 text-sm font-semibold">{row.slotNumber} · {row.zoneName}</p><p className="mt-1 text-[10px] text-zinc-500">{row.registrationNumber} · {row.vehicleName}</p><p className="mt-2 text-[10px] text-zinc-500">{formatDate(row.startTime,{day:'2-digit',month:'short'})} · {formatTime(row.startTime)} – {formatTime(row.endTime)}</p><p className="mt-3 text-[10px] text-zinc-400">Free campus reservation</p><Button size="sm" variant="outline" className="mt-3" onClick={() => download(`qr-reservation-${row.reservationId}`)}><Download size={13}/>Save pass</Button></div></CardContent></Card>)}
      {!priority && !reservations.length && <div className="xl:col-span-2 rounded-2xl border border-dashed border-zinc-300 bg-white p-12 text-center"><IdCard size={28} className="mx-auto mb-3 text-zinc-300"/><p className="text-sm font-semibold">No active passes</p><p className="mt-1 text-xs text-zinc-500">A pass appears here after an eligible reservation is confirmed or a priority vehicle is assigned.</p></div>}
    </div>}
    <div className="mt-5 rounded-xl border border-zinc-200 bg-white p-4 text-[10px] leading-5 text-zinc-500">QR credentials are unique and stateful. Do not share screenshots with other users. The platform records entry and applies time-window-based reservation release; it does not use camera or sensor verification.</div>
  </div>
}
