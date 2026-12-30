import { ArrowDownRight, ArrowUpRight } from 'lucide-react'
import { Card } from '../ui/card'

export default function StatCard({ label, value, detail, icon: Icon, trend, negative = false, accent = false }) {
  return <Card className="stat-card overflow-hidden p-5">
    <div className="flex items-start justify-between"><div><p className="text-[10px] font-medium uppercase tracking-[.12em] text-zinc-400">{label}</p><div className="mt-3 font-display text-[28px] font-semibold leading-none tracking-tight text-zinc-950">{value}</div><p className="mt-2 text-[10px] text-zinc-500">{detail}</p></div><div className={`flex h-9 w-9 items-center justify-center rounded-xl ${accent ? 'bg-zinc-950 text-white' : 'bg-zinc-100 text-zinc-700'}`}><Icon size={17} strokeWidth={1.8} /></div></div>
    {trend && <div className={`mt-4 flex items-center gap-1 text-[10px] font-semibold ${negative ? 'text-amber-700' : 'text-emerald-700'}`}>{negative ? <ArrowDownRight size={13} /> : <ArrowUpRight size={13} />}{trend}<span className="font-normal text-zinc-400">vs last week</span></div>}
  </Card>
}
