import { useCallback, useEffect, useState } from 'react'
import { CheckCircle2, Clock3, DoorOpen, IdCard, ShieldCheck, TicketCheck } from 'lucide-react'
import { toast } from 'sonner'
import { api } from '../../lib/api'
import { formatDate, formatTime, titleCase } from '../../lib/utils'
import PageHeading from '../../components/shared/PageHeading'
import { Button } from '../../components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/card'
import { Badge, StatusBadge } from '../../components/ui/badge'

export default function Gate() {
  const [passes, setPasses] = useState([])
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(null)
  const [last, setLast] = useState(null)

  const loadPasses = useCallback(async (silent = false) => {
    if (!silent) setLoading(true)
    try {
      const rows = await api.gatePending()
      setPasses(Array.isArray(rows) ? rows : [])
    } catch (error) {
      if (!silent) toast.error(error.message)
    } finally {
      if (!silent) setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadPasses()
    const timer = window.setInterval(() => loadPasses(true), 5000)
    return () => window.clearInterval(timer)
  }, [loadPasses])

  const recordEntry = async row => {
    setBusy(row.assignmentId || row.reservationId)
    try {
      const result = row.recordType === 'PRIORITY'
        ? await api.gatePriorityEntry(row.assignmentId)
        : await api.gateCheckIn(row.reservationId)
      setLast({ row, result })
      toast.success(row.recordType === 'PRIORITY' ? 'Priority entry recorded.' : 'Reservation entry recorded. Bay inventory updated to occupied.')
      await loadPasses(true)
    } catch (error) {
      toast.error(error.message)
      await loadPasses(true)
    } finally {
      setBusy(null)
    }
  }

  return <div className="animate-fade-up admin-page admin-page--gate">
    <PageHeading
      eyebrow="OPERATIONS / ACCESS TERMINAL"
      title="Campus gate terminal"
      description="Customer-generated parking passes appear here automatically. Verify the person and vehicle, then record entry."
    />
    <div className="grid gap-4 xl:grid-cols-[1.3fr_.7fr]">
      <div className="space-y-4">
        <Card>
          <CardHeader className="flex-row items-center justify-between gap-3">
            <div>
              <CardTitle>Passes awaiting entry</CardTitle>
              <p className="mt-1 text-xs text-zinc-500">New customer passes appear automatically without entering a pass ID.</p>
            </div>
            <div className="flex items-center gap-2">
              <Badge variant="outline">{passes.length} pending</Badge>
              <span className="inline-flex items-center gap-1.5 text-[9px] font-semibold text-emerald-700"><span className="h-1.5 w-1.5 rounded-full bg-emerald-500"/>LIVE</span>
            </div>
          </CardHeader>
          <CardContent className="space-y-3">
            {loading ? <div className="py-12 text-center text-xs text-zinc-400">Loading generated passes…</div> : passes.map(row => (
              <Card key={`${row.recordType}-${row.assignmentId || row.reservationId}`} className="border-zinc-200 shadow-none">
                <CardContent className="p-4 sm:p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-zinc-100"><IdCard size={17}/></div>
                      <div>
                        <p className="text-xs font-bold text-zinc-900">{row.userName}</p>
                        <p className="mt-0.5 text-[9px] text-zinc-500">{titleCase(row.role)} · {row.recordType === 'PRIORITY' ? 'Dedicated priority pass' : 'Customer parking pass'}</p>
                      </div>
                    </div>
                    <StatusBadge status={row.status}/>
                  </div>
                  <div className="mt-4 grid gap-3 rounded-xl bg-zinc-50 p-3.5 sm:grid-cols-2">
                    <div>
                      <p className="text-[9px] text-zinc-400">Pass code</p>
                      <p className="mt-1 font-mono text-xs font-bold">{row.reservationCode}</p>
                    </div>
                    <div>
                      <p className="text-[9px] text-zinc-400">Vehicle registration</p>
                      <p className="mt-1 font-mono text-xs font-bold">{row.registrationNumber}</p>
                      <p className="mt-1 text-[9px] text-zinc-500">{row.vehicleName}</p>
                    </div>
                    <div>
                      <p className="text-[9px] text-zinc-400">Allocated bay</p>
                      <p className="mt-1 font-mono text-xs font-bold">{row.slotNumber}</p>
                      <p className="mt-1 text-[9px] text-zinc-500">{row.zoneCode} · {row.zoneName}</p>
                    </div>
                    <div>
                      <p className="text-[9px] text-zinc-400">Reservation window</p>
                      <p className="mt-1 text-xs font-semibold">{row.startTime ? formatDate(row.startTime, { day: '2-digit', month: 'short' }) : 'Ongoing assignment'}</p>
                      <p className="mt-1 text-[9px] text-zinc-500">{row.startTime ? `${formatTime(row.startTime)} – ${row.endTime ? formatTime(row.endTime) : 'Open-ended'}` : 'Dedicated priority access'}</p>
                    </div>
                  </div>
                  <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                    <p className="text-[10px] text-zinc-500">Confirm the displayed person and number plate against the arriving vehicle.</p>
                    <Button onClick={() => recordEntry(row)} disabled={busy === (row.assignmentId || row.reservationId)}>
                      {busy === (row.assignmentId || row.reservationId) ? 'Recording…' : 'Record entry'} <DoorOpen size={14}/>
                    </Button>
                  </div>
                </CardContent>
              </Card>
            ))}
            {!loading && !passes.length && <div className="rounded-2xl border border-dashed border-zinc-300 bg-white p-10 text-center">
              <TicketCheck size={27} className="mx-auto mb-3 text-zinc-300"/>
              <p className="text-sm font-semibold">No passes awaiting entry</p>
              <p className="mt-1 text-xs text-zinc-500">When a customer generates a parking pass, it will appear here automatically.</p>
            </div>}
          </CardContent>
        </Card>
      </div>
      <div className="space-y-4">
        <Card>
          <CardHeader><CardTitle>Entry protocol</CardTitle></CardHeader>
          <CardContent className="space-y-4 pt-0">
            {[
              ['01', 'Automatic pass visibility', 'Customer reservations and active dedicated priority passes appear in this terminal automatically.'],
              ['02', 'Identity and vehicle', 'Verify the displayed person, role and number plate against the approaching vehicle.'],
              ['03', 'Record entry', 'Choose Record entry. Customer reservations are updated to OCCUPIED and the bay inventory reflects the vehicle.'],
            ].map(([number, title, description]) => <div key={number} className="flex gap-3">
              <span className="font-mono text-xs font-semibold text-zinc-300">{number}</span>
              <div><p className="text-xs font-semibold">{title}</p><p className="mt-1 text-[10px] leading-5 text-zinc-500">{description}</p></div>
            </div>)}
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>Recent terminal action</CardTitle></CardHeader>
          <CardContent className="pt-0">
            {last ? <div className="rounded-xl border border-emerald-100 bg-emerald-50 p-4">
              <div className="flex items-center gap-2 text-emerald-700"><CheckCircle2 size={15}/><span className="text-xs font-semibold">Entry record created</span></div>
              <p className="mt-2 text-xs font-semibold">{last.row.userName} · {last.row.registrationNumber}</p>
              <p className="mt-1 text-[10px] text-emerald-700">{last.row.reservationCode} · {new Date(last.result.checkinTime || Date.now()).toLocaleTimeString()}</p>
            </div> : <div className="py-5 text-center"><Clock3 size={19} className="mx-auto mb-2 text-zinc-300"/><p className="text-xs font-semibold">No action recorded in this session</p></div>}
          </CardContent>
        </Card>
        <div className="rounded-xl border border-zinc-200 bg-white p-4">
          <div className="flex items-start gap-3"><ShieldCheck size={16} className="mt-0.5 text-zinc-700"/><div>
            <p className="text-xs font-semibold">Software-only departure policy</p>
            <p className="mt-1 text-[10px] leading-5 text-zinc-500">The customer may declare an exit, but no exit scan can prove physical vehicle departure. The slot is released only by the configured reservation end and clearance schedule. This terminal intentionally has no manual checkout action.</p>
          </div></div>
        </div>
      </div>
    </div>
  </div>
}
