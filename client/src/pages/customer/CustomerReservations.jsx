import { useEffect, useState } from 'react'
import { CalendarClock, Clock3, LogOut, QrCode, RefreshCw } from 'lucide-react'
import { toast } from 'sonner'
import { customerApi } from '../../lib/api'
import { formatDate, formatTime } from '../../lib/utils'
import PageHeading from '../../components/shared/PageHeading'
import { Button } from '../../components/ui/button'
import { Badge, StatusBadge } from '../../components/ui/badge'
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/card'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '../../components/ui/dialog'

export default function CustomerReservations() {
  const [rows, setRows] = useState([])
  const [loading, setLoading] = useState(true)
  const [refresh, setRefresh] = useState(0)
  const [selected, setSelected] = useState(null)
  const [busy, setBusy] = useState(false)
  const load = () => { setLoading(true); customerApi.reservations().then(setRows).catch(e => toast.error(e.message)).finally(() => setLoading(false)) }
  useEffect(() => { load() }, [refresh])
  const declareExit = async () => {
    if (!selected) return
    setBusy(true)
    try {
      const result = await customerApi.declareExit(selected.reservationId)
      toast.success(result.alreadyDeclared ? 'Your exit declaration is already recorded.' : 'Exit declaration recorded. Your bay remains blocked until its scheduled release time.')
      setSelected(null); setRefresh(v => v + 1)
    } catch (error) { toast.error(error.message) } finally { setBusy(false) }
  }
  return <div className="animate-fade-up customer-page customer-page--reservations">
    <PageHeading eyebrow="CUSTOMER / RECORDS" title="My reservations" description="Review each allocation, its rule-checked state and its scheduled release window." actions={<Button variant="outline" onClick={() => setRefresh(v => v + 1)}><RefreshCw size={14}/>Refresh records</Button>}/>
    <div className="mb-5 grid gap-3 sm:grid-cols-3">
      {[['Upcoming', rows.filter(r => r.status === 'RESERVED').length], ['In use', rows.filter(r => ['OCCUPIED','EXIT_DECLARED'].includes(r.status)).length], ['Completed', rows.filter(r => r.status === 'COMPLETED').length]].map(([label,value]) => <Card key={label} className="p-4"><p className="text-[10px] text-zinc-500">{label}</p><p className="mt-1 font-display text-2xl font-semibold">{value}</p></Card>)}
    </div>
    <div className="space-y-3">
      {loading && <Card className="p-8 text-center text-sm text-zinc-400">Loading your reservation register…</Card>}
      {!loading && rows.length === 0 && <Card className="p-10 text-center"><CalendarClock className="mx-auto mb-3 text-zinc-300" size={28}/><p className="text-sm font-semibold">No reservations yet</p><p className="mt-1 text-xs text-zinc-500">When you reserve a bay, the record and QR pass will appear here.</p></Card>}
      {rows.map(row => <Card key={row.reservationId}><CardContent className="grid gap-4 p-5 md:grid-cols-[1.4fr_1fr_auto] md:items-center">
        <div className="min-w-0"><div className="flex flex-wrap items-center gap-2"><span className="font-mono text-xs font-bold">{row.reservationCode}</span><StatusBadge status={row.status}/></div><p className="mt-2 text-sm font-semibold">{row.slotNumber} <span className="font-normal text-zinc-400">· {row.zoneName}</span></p><p className="mt-1 text-[10px] text-zinc-500">{row.registrationNumber} · {row.vehicleName}</p></div>
        <div className="text-xs"><p className="font-medium">{formatDate(row.startTime,{day:'2-digit',month:'short',year:'numeric'})}</p><p className="mt-1 text-[10px] text-zinc-500">{formatTime(row.startTime)} – {formatTime(row.endTime)}</p></div>
        <div className="flex flex-wrap gap-2">{['RESERVED','OCCUPIED','EXIT_DECLARED'].includes(row.status) && <Button size="sm" variant="outline" onClick={() => window.location.assign('/customer/passes')}><QrCode size={13}/>Pass</Button>}{row.status === 'OCCUPIED' && <Button size="sm" variant="outline" onClick={() => setSelected(row)}><LogOut size={13}/>Declare exit</Button>}</div>
        {row.status === 'EXIT_DECLARED' && <div className="md:col-span-3 rounded-lg bg-amber-50 px-3 py-2 text-[10px] text-amber-800">Your exit declaration is recorded. This is not physical verification and does not release the bay early. The reservation remains blocked until the scheduled end and clearance buffer.</div>}
      </CardContent></Card>)}
    </div>
    <Dialog open={Boolean(selected)} onOpenChange={open => !open && setSelected(null)}><DialogContent><DialogHeader><DialogTitle>Declare your exit?</DialogTitle><DialogDescription>This records your declaration only. It will not release the bay immediately or prove that the vehicle has physically departed.</DialogDescription></DialogHeader><div className="rounded-xl bg-zinc-50 p-4"><p className="font-mono text-xs font-bold">{selected?.reservationCode}</p><p className="mt-1 text-sm font-semibold">{selected?.slotNumber} · {selected?.registrationNumber}</p><p className="mt-1 text-[10px] text-zinc-500">Scheduled end: {selected && formatDate(selected.endTime)} at {selected && formatTime(selected.endTime)}</p></div><div className="mt-5 flex justify-end gap-2"><Button variant="outline" onClick={() => setSelected(null)}>Keep reservation</Button><Button onClick={declareExit} disabled={busy}>{busy?'Recording…':'Confirm declaration'}</Button></div></DialogContent></Dialog>
  </div>
}
