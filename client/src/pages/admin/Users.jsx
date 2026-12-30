import { useEffect, useMemo, useRef, useState } from 'react'
import { CheckCircle2, FileUp, Plus, Search, ShieldCheck, UserRound } from 'lucide-react'
import { toast } from 'sonner'
import { api } from '../../lib/api'
import { formatDate, titleCase } from '../../lib/utils'
import PageHeading from '../../components/shared/PageHeading'
import { Button } from '../../components/ui/button'
import { Input, Label } from '../../components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../../components/ui/select'
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/card'
import { Badge, StatusBadge } from '../../components/ui/badge'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../../components/ui/table'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '../../components/ui/dialog'
import { EmptyState } from '../../components/ui/empty-state'

function readIdentifierCsv(text) {
  const lines = String(text || '').replace(/^\uFEFF/, '').split(/\r?\n/).map(line => line.trim()).filter(Boolean)
  if (lines.length < 2) throw new Error('The CSV must contain a header and at least one institutional ID.')
  const header = lines[0].split(',').map(value => value.trim().toLowerCase().replace(/[^a-z0-9]+/g, '_'))
  const idIndex = header.findIndex(value => ['identifier','institutional_id','usn','roll_number','roll_no','student_id','employee_id','staff_id'].includes(value))
  const roleIndex = header.indexOf('role')
  if (idIndex < 0) throw new Error('Required CSV column: identifier (or usn / employee_id).')
  const entries = lines.slice(1).map(line => {
    const cells = line.split(',').map(value => value.trim().replace(/^"|"$/g, ''))
    return { institutionalId: (cells[idIndex] || '').toUpperCase().replace(/\s+/g, ''), role: (cells[roleIndex] || 'STUDENT').toUpperCase() }
  }).filter(row => row.institutionalId)
  if (!entries.length) throw new Error('No institutional IDs were found in the CSV.')
  if (entries.some(row => !['STUDENT','FACULTY','PRINCIPAL'].includes(row.role))) throw new Error('Role must be STUDENT, FACULTY or PRINCIPAL.')
  if (new Set(entries.map(row => row.institutionalId)).size !== entries.length) throw new Error('The CSV contains duplicate institutional IDs.')
  return entries
}

export default function Users() {
  const [roster, setRoster] = useState([])
  const [visitors, setVisitors] = useState([])
  const [search, setSearch] = useState('')
  const [newUsn, setNewUsn] = useState('')
  const [newRole, setNewRole] = useState('STUDENT')
  const [dialogOpen, setDialogOpen] = useState(false)
  const [review, setReview] = useState(null)
  const [reviewNote, setReviewNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [importBusy, setImportBusy] = useState(false)
  const fileRef = useRef(null)

  const load = () => Promise.all([api.roster(), api.visitorRequests()]).then(([r, v]) => { setRoster(r); setVisitors(v) }).catch(error => toast.error(error.message))
  useEffect(() => { load() }, [])
  const visible = useMemo(() => roster.filter(row => `${row.institutionalId || ''} ${row.role || ''}`.toLowerCase().includes(search.toLowerCase())), [roster, search])
  const pendingVisitors = visitors.filter(row => row.requestStatus === 'PENDING').length

  const addUsn = async event => {
    event.preventDefault()
    const institutionalId = newUsn.trim().toUpperCase().replace(/\s+/g, '')
    if (!institutionalId) return
    setBusy(true)
    try { await api.addRoster({ institutionalId, role: newRole }); toast.success(`${institutionalId} added to the active ${newRole.toLowerCase()} register.`); setNewUsn(''); setNewRole('STUDENT'); setDialogOpen(false); await load() }
    catch (error) { toast.error(error.message) }
    finally { setBusy(false) }
  }

  const importCsv = async event => {
    const file = event.target.files?.[0]
    if (!file) return
    setImportBusy(true)
    try { const entries = readIdentifierCsv(await file.text()); const result = await api.importRoster(entries); toast.success(`${result.importedCount} institutional IDs processed (${result.createdCount} new, ${result.updatedCount} reactivated).`); await load() }
    catch (error) { toast.error(error.message) }
    finally { setImportBusy(false); event.target.value = '' }
  }

  const downloadTemplate = () => {
    const blob = new Blob(['identifier,role\r\n'], { type: 'text/csv;charset=utf-8' })
    const url = URL.createObjectURL(blob); const anchor = document.createElement('a'); anchor.href = url; anchor.download = 'parkwise-institutional-id-register.csv'; anchor.click(); URL.revokeObjectURL(url)
  }

  const decideVisitor = async decision => {
    if (!review) return
    setBusy(true)
    try { await api.reviewVisitorRequest(review.requestId, decision, reviewNote); toast.success(`Visitor request ${decision.toLowerCase()}.`); setReview(null); setReviewNote(''); await load() }
    catch (error) { toast.error(error.message) }
    finally { setBusy(false) }
  }

  return <div className="animate-fade-up admin-page admin-page--users">
    <PageHeading eyebrow="IDENTITY CONTROL / CAMPUS REGISTER" title="Institutional ID register" description="Maintain only USNs, roll numbers and employee IDs with their account category. Students and staff enter their own profile details." actions={<div className="flex flex-wrap gap-2"><input ref={fileRef} type="file" accept=".csv,text/csv" className="hidden" onChange={importCsv}/><Button variant="outline" onClick={downloadTemplate}>CSV template</Button><Button variant="outline" disabled={importBusy} onClick={()=>fileRef.current?.click()}><FileUp size={14}/>{importBusy?'Importing…':'Import ID list'}</Button><Button onClick={()=>setDialogOpen(true)}><Plus size={14}/>Add ID</Button></div>}/>
    <div className="mb-5 grid gap-3 sm:grid-cols-3"><Card className="p-4"><p className="text-[10px] text-zinc-500">IDs in register</p><p className="mt-2 font-display text-3xl font-semibold">{roster.length}</p></Card><Card className="p-4"><p className="text-[10px] text-zinc-500">Active IDs</p><p className="mt-2 font-display text-3xl font-semibold">{roster.filter(r=>r.isActive).length}</p></Card><Card className="p-4"><p className="text-[10px] text-zinc-500">Visitor requests</p><p className="mt-2 font-display text-3xl font-semibold">{pendingVisitors}</p></Card></div>
    <Card><CardHeader className="flex-row items-center justify-between"><div><CardTitle>Approved student & staff identifiers</CardTitle><p className="mt-1 text-xs text-zinc-500">CSV columns: identifier, role. No name, email, phone, department, programme, semester or section data is required from the administrator.</p></div><Badge variant="dark">{roster.length} RECORDS</Badge></CardHeader><CardContent className="p-0"><div className="border-y border-zinc-100 p-4"><div className="relative max-w-sm"><Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400"/><Input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search USN, roll or employee ID…" className="h-9 pl-9 text-xs"/></div></div><div className="max-h-[560px] overflow-auto"><Table><TableHeader><TableRow><TableHead>Institutional identifier</TableHead><TableHead>Register status</TableHead><TableHead>Added on</TableHead><TableHead className="text-right">Type</TableHead></TableRow></TableHeader><TableBody>{visible.map(row=><TableRow key={row.rosterId}><TableCell className="font-mono text-xs font-semibold">{row.institutionalId}</TableCell><TableCell><StatusBadge status={row.isActive?'ACTIVE':'INACTIVE'}/></TableCell><TableCell className="text-xs text-zinc-500">{formatDate(row.createdAt,{day:'2-digit',month:'short',year:'numeric'})}</TableCell><TableCell className="text-right"><Badge variant="outline">{titleCase(row.role||'STUDENT')}</Badge></TableCell></TableRow>)}{!visible.length&&<TableRow><TableCell colSpan={4}><EmptyState title="No matching identifiers" description="Import authorized student/staff identifiers or add one record."/></TableCell></TableRow>}</TableBody></Table></div></CardContent></Card>
    <Card className="mt-5"><CardHeader className="flex-row items-center justify-between"><div><CardTitle>Visitor access requests</CardTitle><p className="text-xs text-zinc-500">Visitors still need host and purpose approval; student USNs do not.</p></div><Badge variant={pendingVisitors?'warning':'outline'}>{pendingVisitors} PENDING</Badge></CardHeader><CardContent className="p-0"><Table><TableHeader><TableRow><TableHead>Visitor</TableHead><TableHead>Host & purpose</TableHead><TableHead>Visit date</TableHead><TableHead>Status</TableHead><TableHead className="text-right">Decision</TableHead></TableRow></TableHeader><TableBody>{visitors.map(item=><TableRow key={item.requestId}><TableCell><p className="text-xs font-semibold">{item.fullName}</p><p className="text-[10px] text-zinc-500">{item.email}</p></TableCell><TableCell><p className="text-xs">{item.hostName}</p><p className="text-[10px] text-zinc-500">{item.visitPurpose}</p></TableCell><TableCell className="text-xs">{formatDate(item.visitDate)}</TableCell><TableCell><StatusBadge status={item.requestStatus}/></TableCell><TableCell className="text-right">{item.requestStatus==='PENDING'?<div className="flex justify-end gap-2"><Button size="sm" variant="outline" onClick={()=>{setReview(item);setReviewNote('')}}>Review</Button></div>:<span className="text-[10px] text-zinc-400">Reviewed</span>}</TableCell></TableRow>)}{!visitors.length&&<TableRow><TableCell colSpan={5}><EmptyState title="No visitor requests"/></TableCell></TableRow>}</TableBody></Table></CardContent></Card>
    <Dialog open={dialogOpen} onOpenChange={setDialogOpen}><DialogContent><DialogHeader><DialogTitle>Add an institutional identifier</DialogTitle><DialogDescription>Only the identifier and account category are stored. The student or staff member supplies their own profile details during registration.</DialogDescription></DialogHeader><form onSubmit={addUsn} className="space-y-4"><div><Label>USN / roll / employee ID</Label><Input value={newUsn} onChange={e=>setNewUsn(e.target.value.toUpperCase())} placeholder="Enter official institutional ID" required autoFocus/></div><div><Label>Account category</Label><Select value={newRole} onValueChange={setNewRole}><SelectTrigger><SelectValue/></SelectTrigger><SelectContent><SelectItem value="STUDENT">Student</SelectItem><SelectItem value="FACULTY">Faculty</SelectItem><SelectItem value="PRINCIPAL">Principal</SelectItem></SelectContent></Select></div><div className="flex justify-end gap-2"><Button type="button" variant="outline" onClick={()=>setDialogOpen(false)}>Cancel</Button><Button type="submit" disabled={busy}>{busy?'Saving…':'Add to register'}</Button></div></form></DialogContent></Dialog>
    <Dialog open={Boolean(review)} onOpenChange={open=>!open&&setReview(null)}><DialogContent><DialogHeader><DialogTitle>Review visitor access</DialogTitle><DialogDescription>Approve or reject the visit request.</DialogDescription></DialogHeader>{review&&<div className="space-y-3"><div className="rounded-xl bg-zinc-50 p-4"><p className="text-sm font-semibold">{review.fullName}</p><p className="text-xs text-zinc-500">{review.hostName} · {review.visitPurpose}</p></div><div><Label>Review note (optional)</Label><Input value={reviewNote} onChange={e=>setReviewNote(e.target.value)} /></div><div className="flex justify-end gap-2"><Button variant="outline" onClick={()=>setReview(null)}>Cancel</Button><Button variant="destructive" disabled={busy} onClick={()=>decideVisitor('REJECTED')}>Reject</Button><Button disabled={busy} onClick={()=>decideVisitor('APPROVED')}>Approve</Button></div></div>}</DialogContent></Dialog>
  </div>
}
