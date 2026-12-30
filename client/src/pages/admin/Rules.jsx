import { useEffect, useMemo, useState } from 'react'
import { Check, ChevronRight, CircleHelp, RotateCcw, Save, ShieldCheck, SlidersHorizontal, Zap } from 'lucide-react'
import { toast } from 'sonner'
import { api } from '../../lib/api'
import PageHeading from '../../components/shared/PageHeading'
import { Button } from '../../components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/card'
import { Input, Label } from '../../components/ui/input'
import { Badge } from '../../components/ui/badge'
import { Switch } from '../../components/ui/switch'
import { titleCase } from '../../lib/utils'

const categoryCopy = {
  ACCESS: 'Identity, role permissions and institutional eligibility.',
  TIME: 'Booking windows, duration and time-based restrictions.',
  FINANCIAL: 'Unpaid balances, no-show policy and penalty calculations.',
  OPERATIONS: 'Gate workflows, arrival windows and operational safety.',
}
const coreChecks = [
  ['R01','Account status','Institutional account must be active.'],
  ['R02','Permit standing','Vehicle ownership, permit status and expiry.'],
  ['R03','Resource status','Zone is open and bay is operational.'],
  ['R04','Role authorization','Campus role is allowed in the selected zone.'],
  ['R05','Vehicle compatibility','Vehicle category and bay facilities match.'],
  ['R06','Financial standing','Outstanding fines are within the configured threshold.'],
  ['R07','Time boundaries','Start and end are valid and within the advance window.'],
  ['R08','Duration ceiling','Role-specific maximum continuous duration.'],
  ['R09','Daily quota','Daily booking allowance is not exceeded.'],
  ['R10','Temporal exclusion','No overlapping active reservation exists for the bay.'],
]

export default function Rules() {
  const [rules, setRules] = useState([])
  const [drafts, setDrafts] = useState({})
  const [saving, setSaving] = useState(null)
  const [enabled, setEnabled] = useState(true)
  useEffect(() => { api.rules().then(rows => { setRules(rows); setDrafts(Object.fromEntries(rows.map(r => [r.ruleKey, r.ruleValue]))); const quota = rows.find(r => r.ruleKey === 'ENABLE_DAILY_QUOTA'); if (quota) setEnabled(String(quota.ruleValue).toLowerCase() === 'true') }).catch(e => toast.error(e.message)) }, [])
  const groups = useMemo(() => ['ACCESS','TIME','FINANCIAL','OPERATIONS'].map(category => ({ category, items: rules.filter(r => r.category === category) })), [rules])
  const save = async rule => {
    setSaving(rule.ruleKey)
    try { const result = await api.updateRule(rule.ruleKey, drafts[rule.ruleKey]); setRules(prev => prev.map(r => r.ruleKey === rule.ruleKey ? { ...r, ruleValue: result.ruleValue } : r)); toast.success(`${rule.ruleName} updated`) }
    catch (e) { toast.error(e.message) } finally { setSaving(null) }
  }
  const toggleQuota = async value => {
    setEnabled(value)
    const rule = rules.find(r => r.ruleKey === 'ENABLE_DAILY_QUOTA')
    if (!rule) return
    setDrafts(prev => ({ ...prev, ENABLE_DAILY_QUOTA: String(value) }))
    try { await api.updateRule('ENABLE_DAILY_QUOTA', String(value)); toast.success(`Daily quota enforcement ${value ? 'enabled' : 'disabled'}`) }
    catch (e) { setEnabled(!value); toast.error(e.message) }
  }
  return <div className="animate-fade-up admin-page admin-page--rules">
    <PageHeading eyebrow="Policy / Rule engine" title="Eligibility configuration" description="A configurable policy layer. Every reservation is checked against all ten rules before it enters the register." actions={<Badge variant="success" dot>ENGINE ACTIVE</Badge>} />
    <div className="mb-5 grid gap-4 xl:grid-cols-[1.35fr_1fr]">
      <Card className="bg-zinc-950 text-white"><CardContent className="flex items-center gap-4 p-5"><div className="flex h-11 w-11 items-center justify-center rounded-xl bg-white/10"><ShieldCheck size={22}/></div><div className="min-w-0 flex-1"><div className="font-display text-2xl font-semibold">10 / 10</div><p className="mt-1 text-[10px] text-zinc-400">Non-short-circuiting eligibility checks</p></div><div className="hidden rounded-full border border-white/15 px-3 py-1.5 text-[9px] font-semibold tracking-widest text-zinc-300 sm:block">PYTHON ENGINE · :5001</div></CardContent></Card>
      <Card><CardContent className="flex h-full items-center justify-between p-5"><div><p className="text-xs font-semibold">Daily quota enforcement</p><p className="mt-1 max-w-xs text-[10px] text-zinc-500">Apply role-based reservation limits per campus day.</p></div><Switch checked={enabled} onCheckedChange={toggleQuota}/></CardContent></Card>
    </div>
    <div className="mb-5 grid gap-3 md:grid-cols-2 xl:grid-cols-5">{coreChecks.map(([code,name,description],i)=><div key={code} className="rounded-xl border border-zinc-200 bg-white p-3"><div className="mb-3 flex items-center justify-between"><span className="font-mono text-[10px] font-semibold text-zinc-400">{code}</span><span className="flex h-5 w-5 items-center justify-center rounded-full bg-emerald-50 text-emerald-700"><Check size={11}/></span></div><p className="text-[11px] font-semibold">{name}</p><p className="mt-1 text-[9px] leading-relaxed text-zinc-500">{description}</p></div>)}</div>
    <div className="space-y-4">{groups.map(group=><Card key={group.category}><CardHeader className="flex-row items-center justify-between"><div><CardTitle>{titleCase(group.category)} policies</CardTitle><p className="mt-1 text-[10px] text-zinc-500">{categoryCopy[group.category]}</p></div><Badge>{group.items.length} parameters</Badge></CardHeader><CardContent className="space-y-0 pt-0">{group.items.map(rule=><div key={rule.ruleKey} className="flex flex-col gap-3 border-t border-zinc-100 py-4 sm:flex-row sm:items-center"><div className="min-w-0 flex-1"><div className="text-xs font-semibold text-zinc-800">{rule.ruleName}</div><div className="mt-1 max-w-2xl text-[10px] leading-relaxed text-zinc-500">{rule.description}</div><div className="mt-1 font-mono text-[8px] text-zinc-400">{rule.ruleKey}</div></div><div className="flex items-center gap-2"><div className="w-[145px]"><Input value={drafts[rule.ruleKey] ?? rule.ruleValue} onChange={e=>setDrafts(prev=>({...prev,[rule.ruleKey]:e.target.value}))} className="h-9 font-mono text-xs" /></div><Button size="icon" variant="outline" className="h-9 w-9" disabled={saving===rule.ruleKey || drafts[rule.ruleKey]===rule.ruleValue} onClick={()=>save(rule)} title="Save rule"><Save size={14}/></Button></div></div>)}</CardContent></Card>)}</div>
    <div className="mt-5 rounded-xl border border-zinc-200 bg-white p-4"><div className="flex items-start gap-3"><Zap size={16} className="mt-0.5 text-zinc-500"/><div><p className="text-xs font-semibold">Rule evaluation guarantee</p><p className="mt-1 text-[10px] leading-relaxed text-zinc-500">The engine accumulates every pass and failure in a single response. A failed check never short-circuits the remaining rules, so operators receive a complete explanation of why a booking was accepted or blocked. Rule updates are recorded in the append-only audit ledger.</p></div></div></div>
  </div>
}
