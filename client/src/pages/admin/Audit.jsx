import { useEffect, useState } from 'react'
import { Activity, ArrowDownToLine, Fingerprint, LockKeyhole, ShieldCheck, ShieldX } from 'lucide-react'
import { toast } from 'sonner'
import { api } from '../../lib/api'
import { formatDate, formatTime, titleCase } from '../../lib/utils'
import PageHeading from '../../components/shared/PageHeading'
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/card'
import { Badge, StatusBadge } from '../../components/ui/badge'
import { Button } from '../../components/ui/button'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../../components/ui/table'
import { EmptyState } from '../../components/ui/empty-state'

export default function Audit() {
  const [items, setItems] = useState([])
  const [loading, setLoading] = useState(true)
  useEffect(() => { api.audit().then(setItems).catch(e=>toast.error(e.message)).finally(()=>setLoading(false)) }, [])
  const success = items.filter(x=>x.verdict==='SUCCESS').length
  const blocked = items.filter(x=>x.verdict==='BLOCKED').length
  const exportCsv = () => {
    const headers = ['auditId','createdAt','actionType','entityType','entityId','verdict','actor','details','previousHash','eventHash']
    const csv = [headers.join(','), ...items.map(row=>headers.map(h=>JSON.stringify(row[h] ?? '')).join(','))].join('\n')
    const url = URL.createObjectURL(new Blob([csv],{type:'text/csv'})); const a=document.createElement('a'); a.href=url; a.download='parkwise-audit-ledger.csv'; a.click(); URL.revokeObjectURL(url)
  }
  return <div className="animate-fade-up admin-page admin-page--audit">
    <PageHeading eyebrow="Governance / Non-repudiation" title="Audit ledger" description="Chronological records of policy decisions, reservations and operator actions." actions={<Button variant="outline" onClick={exportCsv}><ArrowDownToLine size={14}/>Export ledger</Button>} />
    <div className="mb-5 grid gap-3 sm:grid-cols-3"><Card className="p-4"><div className="flex items-center justify-between text-[10px] text-zinc-500">Ledger events<Activity size={15}/></div><p className="mt-2 font-display text-2xl font-semibold">{items.length}</p></Card><Card className="p-4"><div className="flex items-center justify-between text-[10px] text-zinc-500">Successful actions<ShieldCheck size={15} className="text-emerald-600"/></div><p className="mt-2 font-display text-2xl font-semibold">{success}</p></Card><Card className="p-4"><div className="flex items-center justify-between text-[10px] text-zinc-500">Blocked decisions<ShieldX size={15} className="text-amber-600"/></div><p className="mt-2 font-display text-2xl font-semibold">{blocked}</p></Card></div>
    <Card><CardHeader className="flex-row items-center justify-between"><div><CardTitle>Immutable event register</CardTitle><p className="mt-1 text-[10px] text-zinc-500">New entries are chained to the previous event hash.</p></div><Badge variant="dark"><LockKeyhole size={10}/> APPEND ONLY</Badge></CardHeader><CardContent className="p-0 pt-0"><Table><TableHeader><TableRow><TableHead>Event</TableHead><TableHead>Actor</TableHead><TableHead>Action & entity</TableHead><TableHead>Verdict</TableHead><TableHead>Timestamp</TableHead><TableHead>Integrity hash</TableHead></TableRow></TableHeader><TableBody>{items.map(item=><TableRow key={item.auditId}><TableCell><span className="font-mono text-[10px] text-zinc-400">#{String(item.auditId).padStart(5,'0')}</span></TableCell><TableCell><span className="text-xs font-medium">{item.actor || 'System'}</span></TableCell><TableCell><div className="text-[10px] font-semibold">{titleCase(item.actionType)}</div><div className="mt-1 text-[9px] text-zinc-400">{item.entityType} · {item.entityId}</div><div className="mt-1 max-w-[300px] text-[9px] text-zinc-500">{typeof item.details === 'string' ? item.details : JSON.stringify(item.details)}</div></TableCell><TableCell><StatusBadge status={item.verdict}/></TableCell><TableCell><div className="text-[10px]">{formatDate(item.createdAt)}</div><div className="mt-1 text-[9px] text-zinc-400">{formatTime(item.createdAt)}</div></TableCell><TableCell><div className="flex items-center gap-1.5 font-mono text-[9px] text-zinc-500"><Fingerprint size={12}/>{item.eventHash ? `${item.eventHash.slice(0,10)}…${item.eventHash.slice(-6)}` : 'Seed ledger'}</div></TableCell></TableRow>)}{!loading&&items.length===0&&<TableRow><TableCell colSpan={6}><EmptyState title="No audit events"/></TableCell></TableRow>}{loading&&<TableRow><TableCell colSpan={6} className="py-10 text-center text-xs text-zinc-400">Loading audit ledger…</TableCell></TableRow>}</TableBody></Table></CardContent></Card>
    <div className="mt-4 flex items-start gap-3 rounded-xl border border-zinc-200 bg-white p-4"><LockKeyhole size={16} className="mt-0.5 text-zinc-500"/><div><p className="text-xs font-semibold">Write-once, read-many integrity</p><p className="mt-1 text-[10px] leading-relaxed text-zinc-500">The MySQL schema installs database triggers that reject UPDATE and DELETE operations on audit_logs. Each event also records a SHA-256 hash linked to the preceding event hash, making unexpected changes detectable during review.</p></div></div>
  </div>
}
