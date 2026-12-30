import { useEffect, useMemo, useState } from 'react'
import { AlertCircle, CheckCircle2, Clock3, LoaderCircle, ShieldCheck, Sparkles } from 'lucide-react'
import { QRCodeSVG } from 'qrcode.react'
import { toast } from 'sonner'
import { api } from '../../lib/api'
import { formatDate, formatTime, titleCase } from '../../lib/utils'
import { Button } from '../ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '../ui/dialog'
import { Input, Label, Select } from '../ui/input'
import { Badge } from '../ui/badge'

function localInputDate(hoursFromNow) {
  const date = new Date(Date.now() + hoursFromNow * 3600000)
  const pad = value => String(value).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`
}

export default function ReservationDialog({ open, onOpenChange, onCreated }) {
  const [users, setUsers] = useState([])
  const [vehicles, setVehicles] = useState([])
  const [zones, setZones] = useState([])
  const [slots, setSlots] = useState([])
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [recommending, setRecommending] = useState(false)
  const [recommendation, setRecommendation] = useState(null)
  const [userId, setUserId] = useState('7')
  const [vehicleId, setVehicleId] = useState('5')
  const [zoneId, setZoneId] = useState('3')
  const [slotId, setSlotId] = useState('37')
  const [startTime, setStartTime] = useState(localInputDate(2))
  const [endTime, setEndTime] = useState(localInputDate(4))
  const [evaluation, setEvaluation] = useState(null)
  const [created, setCreated] = useState(null)

  useEffect(() => {
    if (!open) return
    setCreated(null)
    setEvaluation(null)
    setRecommendation(null)
    setLoading(true)
    Promise.all([api.users(), api.vehicles(), api.zones(), api.slots()])
      .then(([u, v, z, s]) => { setUsers(u); setVehicles(v); setZones(z); setSlots(s) })
      .catch(error => toast.error(error.message))
      .finally(() => setLoading(false))
  }, [open])

  const userVehicles = useMemo(() => vehicles.filter(v => Number(v.userId) === Number(userId) && v.permitStatus !== 'REVOKED'), [vehicles, userId])
  const zone = zones.find(z => Number(z.zoneId) === Number(zoneId))
  const selectedUser = users.find(u => Number(u.userId) === Number(userId))
  const userZones = useMemo(() => zones.filter(z => z.isActive && (selectedUser?.role === 'ADMIN' || (z.allowedRoles || []).includes(selectedUser?.role))), [zones, selectedUser])
  const zoneSlots = slots.filter(s => Number(s.zoneId) === Number(zoneId) && (s.liveStatus || s.operationalStatus) !== 'MAINTENANCE' && (s.liveStatus || s.operationalStatus) !== 'OCCUPIED')
  const selectedSlot = slots.find(s => Number(s.slotId) === Number(slotId))

  useEffect(() => { if (userVehicles.length && !userVehicles.some(v => Number(v.vehicleId) === Number(vehicleId))) setVehicleId(String(userVehicles[0].vehicleId)) }, [userVehicles, vehicleId])
  useEffect(() => { if (userZones.length && !userZones.some(z => Number(z.zoneId) === Number(zoneId))) { setZoneId(String(userZones[0].zoneId)); setRecommendation(null) } }, [userZones, zoneId])
  useEffect(() => { if (zoneSlots.length && !zoneSlots.some(s => Number(s.slotId) === Number(slotId))) setSlotId(String(zoneSlots[0].slotId)) }, [zoneSlots, slotId])

  const findBestBay = async () => {
    setRecommending(true)
    try {
      const ranked = await api.recommendations({ userId, vehicleId, role: selectedUser?.role, zoneId })
      if (!ranked.length) { toast.info('No compatible available bay was found in this zone.'); setRecommendation(null); return }
      const best = ranked[0]
      setSlotId(String(best.slotId))
      setRecommendation(best)
      toast.success(`${best.slotNumber} is the best match · ${best.recommendationScore}%`)
    } catch (error) { toast.error(error.message) }
    finally { setRecommending(false) }
  }

  const handleCreate = async event => {
    event.preventDefault()
    setSaving(true)
    setEvaluation(null)
    try {
      const result = await api.createReservation({ userId: Number(userId), vehicleId: Number(vehicleId), slotId: Number(slotId), startTime: new Date(startTime).toISOString(), endTime: new Date(endTime).toISOString() })
      setEvaluation(result.evaluation)
      setCreated(result)
      toast.success(`Reservation ${result.reservationCode} confirmed`)
      onCreated?.(result)
    } catch (error) {
      setEvaluation(error.data?.evaluation || null)
      toast.error(error.message)
    } finally { setSaving(false) }
  }

  const reset = () => { setCreated(null); setEvaluation(null); onOpenChange(false) }
  return <Dialog open={open} onOpenChange={onOpenChange}>
    <DialogContent className="max-w-[650px]">
      {!created ? <>
        <DialogHeader>
          <div className="mb-2 flex h-9 w-9 items-center justify-center rounded-xl bg-zinc-950 text-white"><Sparkles size={17} /></div>
          <DialogTitle>Create a parking reservation</DialogTitle>
          <DialogDescription>Every request is passed through the Python eligibility engine before a bay is committed.</DialogDescription>
        </DialogHeader>
        {loading ? <div className="flex items-center justify-center py-14 text-sm text-zinc-500"><LoaderCircle size={18} className="mr-2 animate-spin" />Loading campus inventory...</div> : <form onSubmit={handleCreate} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div><Label>Campus user</Label><Select value={userId} onChange={e => { setUserId(e.target.value); setRecommendation(null) }} required>{users.filter(u => ['STUDENT','FACULTY','VISITOR'].includes(u.role)).map(u => <option key={u.userId} value={u.userId}>{u.fullName} · {titleCase(u.role)}</option>)}</Select></div>
            <div><Label>Registered vehicle</Label><Select value={vehicleId} onChange={e => { setVehicleId(e.target.value); setRecommendation(null) }} required>{userVehicles.map(v => <option key={v.vehicleId} value={v.vehicleId}>{v.registrationNumber} · {v.makeModel}</option>)}</Select>{userVehicles.length === 0 && <p className="mt-1 text-[10px] text-red-600">No registered vehicles for this user.</p>}</div>
            <div><Label>Parking zone</Label><Select value={zoneId} onChange={e => { setZoneId(e.target.value); setRecommendation(null) }} required>{userZones.map(z => <option key={z.zoneId} value={z.zoneId}>{z.zoneName}</option>)}</Select>{zone && <p className="mt-1 text-[10px] text-zinc-400">Permitted roles: {(zone.allowedRoles || []).join(', ')}</p>}</div>
            <div><div className="mb-1.5 flex items-center justify-between gap-2"><Label className="mb-0">Parking bay</Label><button type="button" onClick={findBestBay} disabled={recommending || !userVehicles.length || !zoneSlots.length} className="inline-flex items-center gap-1 text-[10px] font-semibold text-zinc-700 hover:text-zinc-950 disabled:opacity-50">{recommending ? <LoaderCircle size={11} className="animate-spin"/> : <Sparkles size={11}/>}Smart match</button></div><Select value={slotId} onChange={e => { setSlotId(e.target.value); setRecommendation(null) }} required>{zoneSlots.map(s => <option key={s.slotId} value={s.slotId}>{s.slotNumber} · {s.distanceMeters}m · {s.hourlyRate ? `₹${s.hourlyRate}/hr` : 'Free'}</option>)}</Select>{zoneSlots.length === 0 && <p className="mt-1 text-[10px] text-amber-600">No available bays in this zone.</p>}{recommendation && <p className="mt-1 text-[10px] text-emerald-700">#{recommendation.recommendationRank} match · {recommendation.recommendationScore}% fit · {(recommendation.recommendationReasons || []).join(' · ')}</p>}</div>
            <div><Label>Start time</Label><Input type="datetime-local" value={startTime} onChange={e => setStartTime(e.target.value)} required /></div>
            <div><Label>End time</Label><Input type="datetime-local" value={endTime} onChange={e => setEndTime(e.target.value)} required /></div>
          </div>
          <div className="flex items-center gap-2 rounded-xl border border-zinc-200 bg-zinc-50 p-3"><ShieldCheck size={16} className="shrink-0 text-zinc-700" /><p className="text-[10px] leading-relaxed text-zinc-600">10 validation rules · ownership · permit expiry · zone access · dues · time window · quota · overlap prevention</p></div>
          {evaluation && <div className="max-h-44 overflow-y-auto rounded-xl border border-zinc-200 p-3"><div className="mb-2 flex items-center justify-between"><span className="text-xs font-semibold">Eligibility result</span><Badge variant={evaluation.eligible ? 'success' : 'danger'}>{evaluation.passed}/{evaluation.checked} passed</Badge></div><div className="grid gap-1 sm:grid-cols-2">{evaluation.rules?.map(rule => <div key={rule.code} className="flex items-start gap-2 py-1 text-[10px]"><span className={rule.passed ? 'text-emerald-600' : 'text-red-600'}>{rule.passed ? <CheckCircle2 size={13} /> : <AlertCircle size={13} />}</span><span className="text-zinc-600">{rule.name}</span></div>)}</div></div>}
          <div className="flex justify-end gap-2 border-t border-zinc-100 pt-4"><Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button><Button type="submit" disabled={saving || userVehicles.length === 0 || zoneSlots.length === 0}>{saving && <LoaderCircle size={14} className="animate-spin" />}{saving ? 'Checking rules...' : 'Validate & reserve'}</Button></div>
        </form>}
      </> : <div className="py-3 text-center">
        <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-emerald-50 text-emerald-600"><CheckCircle2 size={25} /></div>
        <Badge variant="success">Reservation confirmed</Badge>
        <h3 className="mt-3 font-display text-2xl font-semibold">You're all set.</h3>
        <p className="mt-1 text-xs text-zinc-500">Your bay has been reserved and added to the register.</p>
        <div className="mx-auto my-5 flex max-w-sm items-center gap-4 rounded-2xl border border-zinc-200 bg-white p-4 text-left">
          <div className="rounded-xl border border-zinc-100 p-2"><QRCodeSVG value={created.qrToken || created.reservationCode} size={104} level="M" /></div>
          <div className="min-w-0 flex-1"><div className="font-mono text-sm font-bold tracking-wide">{created.reservationCode}</div><div className="mt-1 text-xs text-zinc-500">{created.slotNumber || selectedSlot?.slotNumber} · {created.zoneName || zone?.zoneName}</div><div className="mt-2 flex items-center gap-1 text-[10px] text-zinc-400"><Clock3 size={11} />{formatDate(created.startTime)} · {formatTime(created.startTime)}</div><p className="mt-2 text-[9px] text-zinc-400">Present this QR pass at the campus gate.</p></div>
        </div>
        <div className="mb-5 text-[10px] text-zinc-500">Eligibility checks: <span className="font-semibold text-emerald-700">{created.evaluation?.passed || 10}/10 passed</span></div>
        <Button className="w-full" onClick={reset}>Done</Button>
      </div>}
    </DialogContent>
  </Dialog>
}
