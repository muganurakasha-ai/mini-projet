import { useEffect, useState } from 'react'
import { CarFront, Plus, ShieldCheck, X } from 'lucide-react'
import { toast } from 'sonner'
import { customerApi } from '../../lib/api'
import { formatDate, titleCase } from '../../lib/utils'
import PageHeading from '../../components/shared/PageHeading'
import { Button } from '../../components/ui/button'
import { Input, Label } from '../../components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../../components/ui/select'
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/card'
import { Badge, StatusBadge } from '../../components/ui/badge'

const empty = { registrationNumber:'', vehicleType:'TWO_WHEELER', makeModel:'', colour:'' }
export default function CustomerVehicles() {
  const [vehicles,setVehicles]=useState([]); const [form,setForm]=useState(empty); const [show,setShow]=useState(false); const [busy,setBusy]=useState(false)
  const load=()=>customerApi.vehicles().then(setVehicles).catch(e=>toast.error(e.message))
  useEffect(()=>{load()},[])
  const submit=async e=>{e.preventDefault();if(vehicles.length>=3)return toast.error('You can register a maximum of 3 vehicles.');setBusy(true);try{await customerApi.addVehicle(form);toast.success('Vehicle saved and sent to the admin approval queue.');setForm(empty);setShow(false);load()}catch(error){toast.error(error.message)}finally{setBusy(false)}}
  return <div className="animate-fade-up customer-page customer-page--vehicles">
    <PageHeading eyebrow="CUSTOMER / VEHICLES" title="My vehicles" description="Register up to three vehicles. Your details are saved immediately and appear in the administrator approval queue." actions={<Button onClick={()=>setShow(v=>!v)}>{show?<X size={14}/>:<Plus size={14}/>} {show?'Close form':'Add vehicle'}</Button>}/>
    {show&&vehicles.length<3&&<Card className="mb-5"><CardHeader><CardTitle>New vehicle registration</CardTitle><p className="text-xs text-zinc-500">The vehicle is saved immediately. Campus administration can approve or reject the permit.</p></CardHeader><CardContent><form onSubmit={submit} className="grid gap-4 md:grid-cols-2"><div><Label>Registration number</Label><Input value={form.registrationNumber} onChange={e=>setForm({...form,registrationNumber:e.target.value.toUpperCase()})} placeholder="KA25AB1234" required/></div><div><Label>Vehicle category</Label><Select value={form.vehicleType} onValueChange={v=>setForm({...form,vehicleType:v})}><SelectTrigger><SelectValue/></SelectTrigger><SelectContent><SelectItem value="TWO_WHEELER">Two wheeler</SelectItem><SelectItem value="FOUR_WHEELER">Four wheeler</SelectItem></SelectContent></Select></div><div><Label>Make / model</Label><Input value={form.makeModel} onChange={e=>setForm({...form,makeModel:e.target.value})} placeholder="Honda Activa 6G" required/></div><div><Label>Colour (optional)</Label><Input value={form.colour} onChange={e=>setForm({...form,colour:e.target.value})} placeholder="Matte black"/></div><div className="md:col-span-2"><Button type="submit" disabled={busy}>{busy?'Submitting…':'Submit vehicle for approval'} <Plus size={14}/></Button></div></form></CardContent></Card>}
    <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">{vehicles.slice(0,3).map(v=><Card key={v.vehicleId}><CardContent className="p-5"><div className="flex items-start justify-between"><div className="flex h-10 w-10 items-center justify-center rounded-xl bg-zinc-100"><CarFront size={19}/></div><StatusBadge status={v.permitStatus}/></div><p className="mt-4 font-mono text-lg font-bold tracking-wide">{v.registrationNumber}</p><p className="mt-1 text-xs font-medium">{v.makeModel}</p><p className="mt-1 text-[10px] text-zinc-500">{titleCase(v.vehicleType)} {v.colour?`· ${v.colour}`:''}</p><div className="mt-4 flex items-center justify-between border-t border-zinc-100 pt-3 text-[10px]"><span className="text-zinc-400">Permit validity</span><span className="font-medium">{v.permitValidUntil?formatDate(v.permitValidUntil):'Not issued'}</span></div>{v.permitStatus==='PENDING'&&<div className="mt-3 flex items-start gap-2 rounded-lg bg-amber-50 p-3 text-[10px] leading-5 text-amber-800"><ShieldCheck size={14} className="mt-0.5 shrink-0"/>Waiting for an administrator to approve this permit.</div>}</CardContent></Card>)}{vehicles.length===0&&<div className="md:col-span-2 xl:col-span-3 rounded-2xl border border-dashed border-zinc-300 bg-white p-12 text-center"><CarFront size={28} className="mx-auto mb-3 text-zinc-300"/><p className="text-sm font-semibold">No vehicles registered</p><p className="mt-1 text-xs text-zinc-500">Add a vehicle to make eligible reservations.</p></div>}</div>
  </div>
}
