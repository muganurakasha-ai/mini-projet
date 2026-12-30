import { useEffect, useState } from 'react'
import { Activity, ArrowDownToLine, CalendarDays, BarChart3, Clock3, Download, Gauge, TrendingUp } from 'lucide-react'
import { Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis, Area, AreaChart } from 'recharts'
import { toast } from 'sonner'
import { api } from '../../lib/api'
import { formatCurrency } from '../../lib/utils'
import PageHeading from '../../components/shared/PageHeading'
import StatCard from '../../components/dashboard/StatCard'
import { Button } from '../../components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/card'
import { Badge } from '../../components/ui/badge'

const neutralPalette = ['#18181b','#52525b','#a1a1aa','#d4d4d8']
const ChartTip = ({ active, payload, label }) => active && payload?.length ? <div className="rounded-xl border border-zinc-200 bg-white p-3 text-xs shadow-lg"><p className="mb-1 font-semibold">{label}</p>{payload.map(p=><p key={p.dataKey} className="text-zinc-600">{p.name}: {p.value}</p>)}</div> : null

export default function Analytics() {
  const [data, setData] = useState(null)
  useEffect(() => { api.analytics().then(setData).catch(e=>toast.error(e.message)) }, [])
  const s = data?.stats || {}
  const exportCsv = () => {
    const rows = data?.occupancyTrend || []
    const csv = ['day,occupancy,reservations', ...rows.map(r=>`${r.day},${r.occupancy},${r.reservations}`)].join('\n')
    const url=URL.createObjectURL(new Blob([csv],{type:'text/csv'})); const a=document.createElement('a'); a.href=url; a.download='parkwise-weekly-analytics.csv'; a.click(); URL.revokeObjectURL(url)
  }
  return <div className="animate-fade-up admin-page admin-page--analytics">
    <PageHeading eyebrow="Intelligence / Performance" title="Mobility analytics" description="Turn parking operations into measurable campus mobility insights." actions={<Button variant="outline" onClick={exportCsv}><Download size={14}/>Export weekly data</Button>} />
    <div className="mb-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4"><StatCard label="Campus utilization" value={`${s.utilization ?? 0}%`} detail="Occupied or allocated bay capacity" icon={Gauge} trend="4.2%"/><StatCard label="Active bookings" value={s.activeReservations ?? 0} detail="Reserved and currently occupied" icon={CalendarDays} trend="6.8%"/><StatCard label="Registered accounts" value={s.activeUsers ?? 0} detail="Active campus users" icon={Activity} trend="2.1%"/><StatCard label="Open enforcement cases" value={s.pendingViolations ?? 0} detail="Unpaid or unresolved violations" icon={Clock3} negative/></div>
    <div className="grid gap-4 xl:grid-cols-[1.5fr_1fr]">
      <Card><CardHeader><CardTitle>Occupancy trend</CardTitle><p className="text-[10px] text-zinc-500">Daily peak bay utilization and reservation demand.</p></CardHeader><CardContent><div className="h-[300px]"><ResponsiveContainer width="100%" height="100%"><AreaChart data={data?.occupancyTrend || []} margin={{top:10,right:10,left:-20,bottom:0}}><defs><linearGradient id="trendFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#27272a" stopOpacity={.18}/><stop offset="100%" stopColor="#27272a" stopOpacity={0}/></linearGradient></defs><CartesianGrid stroke="#eee" strokeDasharray="3 3" vertical={false}/><XAxis dataKey="day" axisLine={false} tickLine={false} tick={{fontSize:10,fill:'#a1a1aa'}}/><YAxis axisLine={false} tickLine={false} tick={{fontSize:10,fill:'#a1a1aa'}}/><Tooltip content={<ChartTip/>}/><Area type="monotone" dataKey="occupancy" name="Occupancy %" stroke="#18181b" strokeWidth={2.4} fill="url(#trendFill)"/><Area type="monotone" dataKey="reservations" name="Reservations" stroke="#a1a1aa" strokeWidth={1.8} fill="transparent"/></AreaChart></ResponsiveContainer></div></CardContent></Card>
      <Card><CardHeader><CardTitle>Reservation mix</CardTitle><p className="text-[10px] text-zinc-500">Distribution by campus role in the current register.</p></CardHeader><CardContent><div className="h-[225px]"><ResponsiveContainer width="100%" height="100%"><PieChart><Pie data={data?.reservationMix || []} dataKey="value" nameKey="name" innerRadius={58} outerRadius={86} paddingAngle={3}>{(data?.reservationMix || []).map((entry,i)=><Cell key={entry.name} fill={neutralPalette[i%neutralPalette.length]}/>)}</Pie><Tooltip/></PieChart></ResponsiveContainer></div><div className="space-y-2">{(data?.reservationMix || []).map((item,i)=><div key={item.name} className="flex items-center justify-between text-[10px]"><span className="flex items-center gap-2 text-zinc-500"><span className="h-2 w-2 rounded-full" style={{background:neutralPalette[i%neutralPalette.length]}}/>{item.name}</span><span className="font-mono font-semibold">{item.value}</span></div>)}</div></CardContent></Card>
    </div>
    <div className="mt-4 grid gap-4 xl:grid-cols-[1.3fr_1fr]">
      <Card><CardHeader><CardTitle>Zone utilization</CardTitle><p className="text-[10px] text-zinc-500">Compare usage levels across designated parking areas.</p></CardHeader><CardContent><div className="h-[245px]"><ResponsiveContainer width="100%" height="100%"><BarChart data={data?.zones || []} layout="vertical" margin={{top:0,right:14,left:18,bottom:0}}><CartesianGrid stroke="#eee" strokeDasharray="3 3" horizontal={false}/><XAxis type="number" domain={[0,100]} tickFormatter={v=>`${v}%`} axisLine={false} tickLine={false} tick={{fontSize:9,fill:'#a1a1aa'}}/><YAxis dataKey="zoneName" type="category" width={125} axisLine={false} tickLine={false} tick={{fontSize:9,fill:'#71717a'}}/><Tooltip formatter={value=>`${value}%`}/><Bar dataKey="utilization" name="Utilization" fill="#27272a" radius={[0,5,5,0]} barSize={13}/></BarChart></ResponsiveContainer></div></CardContent></Card>
      <Card><CardHeader><CardTitle>Operational readout</CardTitle><p className="text-[10px] text-zinc-500">Signals that help the campus mobility team act.</p></CardHeader><CardContent className="space-y-3">{[
        {icon:TrendingUp,title:'Demand is rising',body:`Current network utilization is ${s.utilization ?? 0}%. Review the busiest configured zones and adjust capacity or time windows before peak arrival periods.`},
        {icon:Clock3,title:'Protect the handover window',body:'The busiest transition is expected around morning and afternoon class changes. Gate check-in windows help reduce bay blocking.'},
        {icon:Activity,title:'Close the enforcement loop',body:`${s.pendingViolations ?? 0} unpaid violation records are awaiting settlement or review.`},
      ].map((x,i)=>{const Icon=x.icon;return <div key={x.title} className="flex gap-3 rounded-xl border border-zinc-100 p-3"><div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-zinc-100 text-zinc-700"><Icon size={14}/></div><div><p className="text-[11px] font-semibold">{x.title}</p><p className="mt-1 text-[9px] leading-relaxed text-zinc-500">{x.body}</p></div></div>})}</CardContent></Card>
    </div>
  </div>
}
