import { useEffect, useMemo, useState } from 'react'
import { CheckCircle2, ClipboardCheck, Search, ShieldAlert, Wallet } from 'lucide-react'
import { toast } from 'sonner'
import { api } from '../../lib/api'
import { formatCurrency, formatDate, titleCase } from '../../lib/utils'
import PageHeading from '../../components/shared/PageHeading'
import { Button } from '../../components/ui/button'
import { Card, CardContent } from '../../components/ui/card'
import { Input, Select } from '../../components/ui/input'
import { Badge, StatusBadge } from '../../components/ui/badge'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../../components/ui/table'
import { EmptyState } from '../../components/ui/empty-state'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '../../components/ui/dialog'

export default function Violations() {
  const [items, setItems] = useState([])
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState('ALL')
  const [busy, setBusy] = useState(null)
  const [refresh, setRefresh] = useState(0)
  const [waiveTarget, setWaiveTarget] = useState(null)
  useEffect(() => { api.violations().then(setItems).catch(e => toast.error(e.message)) }, [refresh])
  const rows = useMemo(() => items.filter(item => (filter === 'ALL' || item.paymentStatus === filter) && [item.userName,item.registrationNumber,item.violationType,item.description].some(v => String(v || '').toLowerCase().includes(query.toLowerCase()))), [items, filter, query])
  const outstanding = items.filter(v => v.paymentStatus === 'UNPAID').reduce((sum, v) => sum + Number(v.fineAmount), 0)
  const settle = async item => {
    setBusy(item.violationId)
    try { await api.settleViolation(item.violationId); toast.success('Fine marked as paid and receipt generated'); setRefresh(v => v + 1) }
    catch (e) { toast.error(e.message) } finally { setBusy(null) }
  }
  const waive = async () => {
    if (!waiveTarget) return
    setBusy(waiveTarget.violationId)
    try { await api.settleViolation(waiveTarget.violationId, 'WAIVED'); toast.success('Fine waived and audit event recorded'); setWaiveTarget(null); setRefresh(v => v + 1) }
    catch (e) { toast.error(e.message) } finally { setBusy(null) }
  }
  return <div className="animate-fade-up admin-page admin-page--violations">
    <PageHeading eyebrow="Compliance / Enforcement" title="Violations & fines" description="Review parking exceptions, unpaid dues and enforcement outcomes." actions={<Badge variant="warning">{items.filter(v=>v.paymentStatus==='UNPAID').length} OPEN CASES</Badge>} />
    <div className="mb-5 grid gap-3 sm:grid-cols-3"><Card className="p-4"><div className="flex items-center justify-between text-[10px] text-zinc-500">Outstanding balance<Wallet size={15}/></div><p className="mt-2 font-display text-2xl font-semibold">{formatCurrency(outstanding)}</p><p className="mt-1 text-[9px] text-zinc-400">Across unpaid enforcement cases</p></Card><Card className="p-4"><div className="flex items-center justify-between text-[10px] text-zinc-500">Total cases<ShieldAlert size={15}/></div><p className="mt-2 font-display text-2xl font-semibold">{items.length}</p><p className="mt-1 text-[9px] text-zinc-400">Recorded violation events</p></Card><Card className="p-4"><div className="flex items-center justify-between text-[10px] text-zinc-500">Settled cases<CheckCircle2 size={15}/></div><p className="mt-2 font-display text-2xl font-semibold">{items.filter(v=>v.paymentStatus!=='UNPAID').length}</p><p className="mt-1 text-[9px] text-zinc-400">Paid or administratively waived</p></Card></div>
    <Card><CardContent className="p-0"><div className="flex flex-wrap gap-2 border-b border-zinc-100 p-4"><div className="relative min-w-[220px] flex-1"><Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400"/><Input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search person, plate or violation..." className="h-9 pl-9 text-xs"/></div><Select value={filter} onChange={e=>setFilter(e.target.value)} className="h-9 w-[150px] text-xs"><option value="ALL">All payment states</option><option value="UNPAID">Unpaid</option><option value="PAID">Paid</option><option value="WAIVED">Waived</option></Select></div>
      <Table><TableHeader><TableRow><TableHead>Case</TableHead><TableHead>Campus user</TableHead><TableHead>Violation</TableHead><TableHead>Assessed</TableHead><TableHead>Amount</TableHead><TableHead>Payment</TableHead><TableHead className="text-right">Resolution</TableHead></TableRow></TableHeader><TableBody>{rows.map(v=><TableRow key={v.violationId}><TableCell><span className="font-mono text-[10px] font-semibold">VIO-{String(v.violationId).padStart(4,'0')}</span></TableCell><TableCell><div className="text-xs font-semibold">{v.userName || `User #${v.userId}`}</div><div className="mt-1 font-mono text-[9px] text-zinc-400">{v.registrationNumber || '—'}</div></TableCell><TableCell><div className="text-[10px] font-semibold">{titleCase(v.violationType)}</div><div className="mt-1 max-w-[220px] text-[9px] leading-relaxed text-zinc-400">{v.description}</div></TableCell><TableCell className="text-[10px]">{formatDate(v.assessedAt || v.createdAt)}</TableCell><TableCell className="font-mono text-xs font-semibold">{formatCurrency(v.fineAmount)}</TableCell><TableCell><StatusBadge status={v.paymentStatus}/></TableCell><TableCell className="text-right">{v.paymentStatus==='UNPAID'?<div className="flex justify-end gap-1"><Button size="sm" variant="outline" className="h-7 px-2 text-[9px]" onClick={()=>setWaiveTarget(v)} disabled={busy===v.violationId}>Waive</Button><Button size="sm" className="h-7 px-2 text-[9px]" onClick={()=>settle(v)} disabled={busy===v.violationId}><ClipboardCheck size={11}/>Settle</Button></div>:<span className="text-[9px] text-zinc-400">{v.receiptNumber || 'Resolved'}</span>}</TableCell></TableRow>)}{rows.length===0&&<TableRow><TableCell colSpan={7}><EmptyState title="No matching cases" description="No violations match the current search and status filters."/></TableCell></TableRow>}</TableBody></Table>
    </CardContent></Card>
    <div className="mt-4 rounded-xl border border-zinc-200 bg-white p-4"><div className="flex items-start gap-3"><Wallet size={16} className="mt-0.5 text-zinc-500"/><div><p className="text-xs font-semibold">Enforcement transparency</p><p className="mt-1 text-[10px] leading-relaxed text-zinc-500">Overstay fines are calculated from the reservation end time and configured grace period. The register records a scheduled closure, not verified physical vehicle departure. Every settlement or waiver is written to the audit trail with the resulting payment state.</p></div></div></div>
    <Dialog open={Boolean(waiveTarget)} onOpenChange={open=>!open&&setWaiveTarget(null)}><DialogContent><DialogHeader><DialogTitle>Waive this fine?</DialogTitle><DialogDescription>This is an administrative decision and will be preserved in the audit register.</DialogDescription></DialogHeader>{waiveTarget&&<div className="space-y-4"><div className="rounded-xl bg-zinc-50 p-4"><p className="font-mono text-xs font-bold">VIO-{String(waiveTarget.violationId).padStart(4,'0')}</p><p className="mt-1 text-sm font-semibold">{waiveTarget.userName||`User #${waiveTarget.userId}`}</p><p className="mt-1 text-xs text-zinc-500">{formatCurrency(waiveTarget.fineAmount)} · {titleCase(waiveTarget.violationType)}</p></div><div className="flex justify-end gap-2"><Button variant="outline" onClick={()=>setWaiveTarget(null)}>Cancel</Button><Button variant="destructive" onClick={waive} disabled={busy===waiveTarget.violationId}>Confirm waiver</Button></div></div>}</DialogContent></Dialog>
  </div>
}
