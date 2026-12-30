import { useEffect, useMemo, useState } from 'react'
import { ArrowRight, CalendarClock, CarFront, CheckCircle2, ChevronLeft, ChevronRight, QrCode, ShieldCheck } from 'lucide-react'
import { QRCodeSVG } from 'qrcode.react'
import { toast } from 'sonner'
import { customerApi } from '../../lib/api'
import { useAuth } from '../../context/AuthContext'
import { titleCase } from '../../lib/utils'
import PageHeading from '../../components/shared/PageHeading'
import { Button } from '../../components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../../components/ui/card'
import { Label } from '../../components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../../components/ui/select'
import { Badge } from '../../components/ui/badge'
import DateTimePicker from '../../components/shared/DateTimePicker'

const PAGE_SIZE = 25
const localDateTime = hours => {
  const date = new Date(Date.now() + hours * 3600000)
  // datetime-local fields have minute precision. Do not round bookings to
  // the next 15-minute block; that made valid future times appear invalid.
  date.setSeconds(0, 0)
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16)
}
const asLocalInput = date => {
  const pad = value => String(value).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`
}
const bayStatus = slot => slot.windowStatus || slot.liveStatus || slot.operationalStatus || 'AVAILABLE'
const statusOrder = { OCCUPIED: 0, RESERVED: 1, PRIORITY_RESERVED: 2, AVAILABLE: 3, MAINTENANCE: 4, UNAVAILABLE: 5 }
const matchesStatusFilter = (slot, filter) => {
  const status = bayStatus(slot)
  if (filter === 'ALL') return true
  if (filter === 'UNAVAILABLE') return ['UNAVAILABLE', 'MAINTENANCE'].includes(status)
  return status === filter
}
const bayStyles = {
  AVAILABLE: 'border-emerald-200 bg-white text-zinc-800 hover:border-emerald-400 hover:bg-emerald-50',
  RESERVED: 'border-zinc-950 bg-black text-white cursor-not-allowed',
  OCCUPIED: 'border-zinc-700 bg-zinc-800 text-white cursor-not-allowed',
  PRIORITY_RESERVED: 'border-indigo-950 bg-indigo-950 text-white cursor-not-allowed',
  MAINTENANCE: 'border-amber-300 bg-amber-50 text-amber-900 cursor-not-allowed',
  UNAVAILABLE: 'border-zinc-300 bg-zinc-100 text-zinc-500 cursor-not-allowed',
}

export default function CustomerReserve() {
  const { user } = useAuth()
  const [zones, setZones] = useState([])
  const [slots, setSlots] = useState([])
  const [vehicles, setVehicles] = useState([])
  const [zoneId, setZoneId] = useState('')
  const [slotId, setSlotId] = useState('')
  const [vehicleId, setVehicleId] = useState('')
  const [startTime, setStartTime] = useState(localDateTime(1))
  const [endTime, setEndTime] = useState(localDateTime(3))
  // Keep the picker minimum stable while the user edits. The submit handler
  // re-checks against the current minute so a page left open cannot book in the past.
  const [startTimeMinimum, setStartTimeMinimum] = useState(() => localDateTime(0))
  const [busy, setBusy] = useState(false)
  const [slotsLoading, setSlotsLoading] = useState(false)
  const [pageIndex, setPageIndex] = useState(0)
  const [statusFilter, setStatusFilter] = useState('ALL')
  const [startTimeValid, setStartTimeValid] = useState(true)
  const [endTimeValid, setEndTimeValid] = useState(true)
  const [created, setCreated] = useState(null)

  const selectedVehicle = vehicles.find(item => String(item.vehicleId) === vehicleId)
  const maxDurationMinutes = ({ STUDENT: 240, FACULTY: 600, PRINCIPAL: 720, VISITOR: 360 })[user?.role] || 240
  const minEndTime = startTime ? asLocalInput(new Date(new Date(startTime).getTime() + 60 * 60000)) : undefined
  const maxEndTime = startTime ? asLocalInput(new Date(new Date(startTime).getTime() + maxDurationMinutes * 60000)) : undefined

  useEffect(() => {
    let active = true
    Promise.all([customerApi.zones(), customerApi.vehicles()])
      .then(([zoneRows, vehicleRows]) => {
        if (!active) return
        setZones(zoneRows)
        setVehicles(vehicleRows)
        const permittedZones = zoneRows.filter(zone => zone.isActive !== false && (!zone.allowedRoles?.length || zone.allowedRoles.includes(user?.role)))
        const approvedVehicles = vehicleRows.filter(vehicle => vehicle.permitStatus === 'ACTIVE')
        if (permittedZones[0]) setZoneId(String(permittedZones[0].zoneId))
        if (approvedVehicles[0]) setVehicleId(String(approvedVehicles[0].vehicleId))
      })
      .catch(error => toast.error(error.message))
    return () => { active = false }
  }, [user?.role])

  useEffect(() => {
    setPageIndex(0)
  }, [zoneId, startTime, endTime, statusFilter])

  useEffect(() => {
    if (!zoneId || !startTime || !endTime || new Date(endTime) <= new Date(startTime)) {
      setSlots([])
      setSlotsLoading(false)
      return undefined
    }
    let active = true
    setSlots([])
    setSlotsLoading(true)
    const params = {
      zoneId,
      vehicleType: selectedVehicle?.vehicleType || '',
      startTime: new Date(startTime).toISOString(),
      endTime: new Date(endTime).toISOString(),
    }
    const fetchSlots = (initial = false) => customerApi.slots(params)
      .then(rows => { if (active) setSlots(rows) })
      .catch(error => { if (active && initial) { setSlots([]); toast.error(error.message) } })
      .finally(() => { if (active && initial) setSlotsLoading(false) })
    fetchSlots(true)
    const timer = window.setInterval(() => fetchSlots(false), 15000)
    return () => { active = false; window.clearInterval(timer) }
  }, [zoneId, startTime, endTime, selectedVehicle?.vehicleType])

  const zone = zones.find(item => String(item.zoneId) === zoneId)
  const sortedSlots = useMemo(
    () => [...slots].sort((a, b) => (statusOrder[bayStatus(a)] ?? 99) - (statusOrder[bayStatus(b)] ?? 99) || String(a.slotNumber).localeCompare(String(b.slotNumber), undefined, { numeric: true })),
    [slots],
  )
  const filteredSlots = useMemo(() => sortedSlots.filter(slot => matchesStatusFilter(slot, statusFilter)), [sortedSlots, statusFilter])
  const availableSlots = useMemo(
    () => sortedSlots.filter(item => bayStatus(item) === 'AVAILABLE' && (!item.reservedForRole || item.reservedForRole === user?.role)),
    [sortedSlots, user?.role],
  )
  const selectedSlot = availableSlots.find(item => String(item.slotId) === slotId) || null
  useEffect(() => {
    if (selectedSlot) return
    if (availableSlots.length) setSlotId(String(availableSlots[0].slotId))
    else setSlotId('')
  }, [availableSlots, selectedSlot])
  useEffect(() => { setPageIndex(index => Math.min(index, Math.max(0, Math.ceil(filteredSlots.length / PAGE_SIZE) - 1))) }, [filteredSlots.length])

  const pageCount = Math.max(1, Math.ceil(filteredSlots.length / PAGE_SIZE))
  const safePageIndex = Math.min(pageIndex, pageCount - 1)
  const pageSlots = filteredSlots.slice(safePageIndex * PAGE_SIZE, (safePageIndex + 1) * PAGE_SIZE)

  const finishBooking = async () => {
    const result = await customerApi.createReservation({
      vehicleId: Number(vehicleId),
      slotId: Number(slotId),
      startTime: new Date(startTime).toISOString(),
      endTime: new Date(endTime).toISOString(),
    })
    setCreated({ ...result, slotNumber: selectedSlot?.slotNumber, zoneName: zone?.zoneName })
    toast.success('Your free parking reservation is confirmed. QR pass generated.')
  }

  const submit = async event => {
    event.preventDefault()
    if (!startTimeValid || !endTimeValid) return toast.error('Check the date and time fields before reserving.')
    if (!slotId || !vehicleId) return toast.error('Add an approved vehicle and choose an available parking bay first.')
    const start = new Date(startTime)
    const end = new Date(endTime)
    if (!Number.isFinite(start.getTime()) || !Number.isFinite(end.getTime())) return toast.error('Enter a valid reservation date and time.')
    const latestStartMinimum = localDateTime(0)
    if (start < new Date(latestStartMinimum)) {
      setStartTimeMinimum(latestStartMinimum)
      return toast.error('Choose a start time from the current minute onwards.')
    }
    if (end <= start) return toast.error('End time must be after start time.')
    if ((end - start) / 60000 > maxDurationMinutes) {
      return toast.error(`Your ${user?.role?.toLowerCase()} account can reserve for at most ${Math.floor(maxDurationMinutes / 60)} hours ${maxDurationMinutes % 60} minutes.`)
    }
    setBusy(true)
    try { await finishBooking() }
    catch (error) { toast.error(error.message) }
    finally { setBusy(false) }
  }

  const pageControls = (
    <div className="flex items-center gap-2">
      <span className="mr-1 text-xs font-medium tabular-nums text-zinc-500">Page {safePageIndex + 1} of {pageCount}</span>
      <Button type="button" variant="outline" size="icon" aria-label="Previous 25 bays" onClick={() => setPageIndex(index => Math.max(0, index - 1))} disabled={safePageIndex === 0}>
        <ChevronLeft size={16}/>
      </Button>
      <Button type="button" variant="outline" size="icon" aria-label="Next 25 bays" onClick={() => setPageIndex(index => Math.min(pageCount - 1, index + 1))} disabled={safePageIndex >= pageCount - 1}>
        <ChevronRight size={16}/>
      </Button>
    </div>
  )

  const savePass = () => {
    const svg = document.getElementById('new-reservation-pass')
    if (!svg) return toast.error('QR pass is not ready yet.')
    const blob = new Blob([new XMLSerializer().serializeToString(svg)], { type: 'image/svg+xml' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `ParkWise-${created.reservationCode}.svg`
    link.click()
    URL.revokeObjectURL(url)
    toast.success('Pass saved to your device.')
  }

  return <div className="animate-fade-up customer-page customer-page--reserve">
    <PageHeading eyebrow="CUSTOMER / RESERVATION" title="Reserve a parking bay" description="Choose your vehicle and time window. ParkWise marks booked, occupied and unavailable bays before you select one."/>

    {created ? <Card className="max-w-2xl">
      <CardContent className="p-7 text-center">
        <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-emerald-50 text-emerald-700"><CheckCircle2 size={25}/></div>
        <Badge variant="success">RESERVATION CONFIRMED</Badge>
        <h2 className="mt-3 font-display text-2xl font-semibold">You're on the register.</h2>
        <p className="mt-1 text-sm text-zinc-500">Keep this digital pass ready for campus entry.</p>
        <div className="mx-auto my-6 flex max-w-md items-center gap-5 rounded-2xl border border-zinc-200 bg-white p-5 text-left">
          <div className="rounded-xl border border-zinc-100 p-2"><QRCodeSVG id="new-reservation-pass" value={created.qrToken || created.reservationCode} size={124}/></div>
          <div className="min-w-0">
            <p className="font-mono text-base font-bold">{created.reservationCode}</p>
            <p className="mt-2 text-sm font-semibold">{created.slotNumber}</p>
            <p className="text-xs text-zinc-500">{created.zoneName}</p>
            <p className="mt-2 text-xs text-zinc-400">Free campus reservation</p>
          </div>
        </div>
        <div className="flex flex-wrap justify-center gap-2">
          <Button variant="outline" onClick={savePass}>Save pass</Button>
          <Button onClick={() => { setCreated(null); window.location.href = '/customer/passes' }}>View all passes <ArrowRight size={14}/></Button>
        </div>
      </CardContent>
    </Card> : <div className="grid gap-4 xl:grid-cols-[minmax(0,1.2fr)_minmax(300px,.8fr)]">
      <Card>
        <CardHeader>
          <CardTitle>Booking details</CardTitle>
          <CardDescription>Choose your vehicle, permitted zone and booking window.</CardDescription>
        </CardHeader>
        <CardContent>
          <form noValidate onSubmit={submit} className="space-y-5">
            <div>
              <Label>Registered vehicle</Label>
              <Select value={vehicleId} onValueChange={setVehicleId}>
                <SelectTrigger><SelectValue placeholder="Select an approved vehicle"/></SelectTrigger>
                <SelectContent>{vehicles.filter(item => item.permitStatus === 'ACTIVE').map(item => <SelectItem key={item.vehicleId} value={String(item.vehicleId)}>{item.registrationNumber} · {item.makeModel}</SelectItem>)}</SelectContent>
              </Select>
              {!vehicles.some(item => item.permitStatus === 'ACTIVE') && <p className="mt-2 text-xs text-amber-700">No approved vehicle is available. Add a vehicle first and wait for its permit to be approved.</p>}
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <Label>Parking zone</Label>
                <Select value={zoneId} onValueChange={setZoneId}>
                  <SelectTrigger><SelectValue placeholder="Select parking zone"/></SelectTrigger>
                  <SelectContent>{zones.filter(item => item.isActive !== false && (!item.allowedRoles?.length || item.allowedRoles.includes(user?.role))).map(item => <SelectItem key={item.zoneId} value={String(item.zoneId)}>{item.zoneName}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <DateTimePicker
                label="Start date & time"
                value={startTime}
                min={startTimeMinimum}
                onChange={nextValue => {
                  setStartTime(nextValue)
                  const nextMax = asLocalInput(new Date(new Date(nextValue).getTime() + maxDurationMinutes * 60000))
                  const nextMin = asLocalInput(new Date(new Date(nextValue).getTime() + 60 * 60000))
                  if (new Date(endTime) < new Date(nextMin)) setEndTime(nextMin)
                  else if (new Date(endTime) > new Date(nextMax)) setEndTime(nextMax)
                }}
                onValidityChange={setStartTimeValid}
                hint="Choose when you plan to enter campus. The earliest start is now."
              />
              <DateTimePicker
                label="End date & time"
                value={endTime}
                min={minEndTime}
                max={maxEndTime}
                onChange={setEndTime}
                onValidityChange={setEndTimeValid}
                hint={`Choose your departure time. Minimum 1 hour · maximum ${Math.floor(maxDurationMinutes / 60)}h ${String(maxDurationMinutes % 60).padStart(2, '0')}m.`}
              />
            </div>

            <div className="rounded-2xl border border-zinc-200 p-4">
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div>
                  <p className="text-sm font-semibold text-zinc-900">Select a parking bay</p>
                  <p className="mt-1 text-xs text-zinc-500">Occupied and reserved bays appear first, followed by available and unavailable spaces.</p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="outline">{availableSlots.length} available</Badge>
                  <div className="w-44">
                    <Select value={statusFilter} onValueChange={setStatusFilter}>
                      <SelectTrigger className="h-9"><SelectValue placeholder="Filter bays"/></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="ALL">All statuses</SelectItem>
                        <SelectItem value="AVAILABLE"><span className="inline-flex items-center gap-2"><span className="h-2 w-2 rounded-full bg-emerald-500"/>Available <span className="ml-1 rounded bg-emerald-50 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide text-emerald-700">Primary</span></span></SelectItem>
                        <SelectItem value="RESERVED">Reserved</SelectItem>
                        <SelectItem value="OCCUPIED">Occupied</SelectItem>
                        <SelectItem value="PRIORITY_RESERVED">Priority reserved</SelectItem>
                        <SelectItem value="UNAVAILABLE">Unavailable / maintenance</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              </div>
              <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-zinc-100 pb-3">
                {[
                  ['AVAILABLE', 'Available'], ['RESERVED', 'Reserved'], ['OCCUPIED', 'Occupied'],
                  ['PRIORITY_RESERVED', 'Priority'], ['MAINTENANCE', 'Maintenance'], ['UNAVAILABLE', 'Unavailable'],
                ].map(([status, label]) => <span key={status} className="inline-flex items-center gap-2 text-[11px] font-medium text-zinc-600">
                  <i className={`h-3.5 w-3.5 rounded border ${bayStyles[status]}`}/>{label}
                </span>)}
              </div>
              <div className="mt-3 flex flex-wrap items-center justify-between gap-3 text-xs text-zinc-500">
                <span>{filteredSlots.length ? `Showing ${safePageIndex * PAGE_SIZE + 1}–${Math.min((safePageIndex + 1) * PAGE_SIZE, filteredSlots.length)} of ${filteredSlots.length} bays` : 'No bays match this status and time window'}</span>
                {pageControls}
              </div>

              {slotsLoading ? <div className="py-12 text-center text-sm text-zinc-400">Checking bay availability…</div> : pageSlots.length ? <div key={`${safePageIndex}-${statusFilter}`} className="mt-4 grid animate-fade-up grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-5">
                {pageSlots.map(slot => {
                  const status = bayStatus(slot)
                  const isSelected = String(slot.slotId) === slotId && status === 'AVAILABLE'
                  const isAvailable = status === 'AVAILABLE'
                  return <button
                    key={slot.slotId}
                    type="button"
                    disabled={!isAvailable}
                    onClick={() => setSlotId(String(slot.slotId))}
                    aria-label={`${slot.slotNumber}, ${titleCase(status)}${isSelected ? ', selected' : ''}`}
                    aria-pressed={isSelected}
                    className={`flex min-h-[96px] flex-col justify-between rounded-2xl border p-3 text-left shadow-sm transition duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-900 focus-visible:ring-offset-2 ${bayStyles[status] || bayStyles.UNAVAILABLE} ${isAvailable ? 'hover:-translate-y-0.5 hover:shadow-md' : ''} ${isSelected ? 'ring-2 ring-emerald-500 ring-offset-2' : ''}`}
                  >
                    <span className="flex w-full items-center justify-between gap-2">
                      <span className="font-display text-sm font-bold tracking-tight">{slot.slotNumber}</span>
                      <CarFront size={17}/>
                    </span>
                    <span className="text-[10px] font-semibold tracking-wide">{slot.vehicleType === 'TWO_WHEELER' ? '2-WHEELER' : slot.vehicleType === 'FOUR_WHEELER' ? '4-WHEELER' : 'ANY VEHICLE'}</span>
                    <span className="text-[10px] font-bold uppercase tracking-[.08em]">{isSelected ? 'Selected' : titleCase(status)}</span>
                  </button>
                })}
              </div> : <div className="py-12 text-center">
                <CarFront size={28} className="mx-auto mb-2 text-zinc-300"/>
                <p className="text-sm font-semibold text-zinc-800">{sortedSlots.length ? 'No bays match this filter' : 'No parking bays configured in this zone'}</p>
                <p className="mt-1 text-xs text-zinc-500">{sortedSlots.length ? 'Choose another status or clear the filter to see all bays.' : 'Try another parking zone or contact the campus administrator.'}</p>
              </div>}
              {filteredSlots.length > PAGE_SIZE && <div className="mt-4 flex justify-end border-t border-zinc-100 pt-3">{pageControls}</div>}
            </div>

            <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-4">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2"><ShieldCheck size={17}/><p className="text-sm font-semibold">Rule-checked reservation</p></div>
                <Badge variant="outline">Max {Math.floor(maxDurationMinutes / 60)}h {String(maxDurationMinutes % 60).padStart(2, '0')}m</Badge>
              </div>
              <p className="mt-1 text-xs leading-5 text-zinc-500">Identity, vehicle ownership, permit status, zone access, bay compatibility, time boundaries, daily quota, outstanding dues and overlapping reservations are checked by the rules service.</p>
            </div>

            <Button type="submit" disabled={busy || slotsLoading || !vehicles.some(item => item.permitStatus === 'ACTIVE') || !slotId} className="h-11 w-full">
              {busy ? 'Checking rules…' : 'Reserve parking bay'} <ArrowRight size={15}/>
            </Button>
          </form>
        </CardContent>
      </Card>

      <div className="space-y-4">
        <Card>
          <CardHeader><CardTitle>Reservation summary</CardTitle><CardDescription>Campus parking is free. Reservations are managed by time-window allocation.</CardDescription></CardHeader>
          <CardContent className="space-y-4">
            <div className="rounded-xl bg-zinc-950 p-5 text-white">
              <p className="text-[10px] font-semibold uppercase tracking-[.18em] text-zinc-400">Campus parking</p>
              <p className="mt-2 font-display text-4xl font-semibold">FREE</p>
              <p className="mt-2 text-sm font-medium text-zinc-200">{selectedSlot ? `${selectedSlot.slotNumber} · ${titleCase(selectedSlot.vehicleType || 'ANY')}` : 'Select an available bay.'}</p>
              {selectedSlot && <p className="mt-1 text-xs text-zinc-400">{zone?.zoneName || selectedSlot.zoneName}</p>}
            </div>
            <div className="flex items-start gap-3"><CalendarClock size={17} className="mt-0.5 text-zinc-500"/><div><p className="text-sm font-semibold">Time-based allocation</p><p className="mt-1 text-xs leading-5 text-zinc-500">Availability is checked for your selected time window, including the configured handover buffer. A bay booked by another user for this period is shown in black as Reserved.</p></div></div>
            <div className="flex items-start gap-3"><QrCode size={17} className="mt-0.5 text-zinc-500"/><div><p className="text-sm font-semibold">Digital QR pass</p><p className="mt-1 text-xs leading-5 text-zinc-500">A unique QR pass is generated automatically and appears in your pass wallet and the admin reservation register.</p></div></div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>Campus priority access</CardTitle></CardHeader>
          <CardContent><p className="text-xs leading-5 text-zinc-500">Faculty and principal vehicles with an administrator-issued priority pass use their dedicated assigned bay directly. They do not need to create a regular reservation.</p></CardContent>
        </Card>
      </div>
    </div>}
  </div>
}
