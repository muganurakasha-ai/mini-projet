import { useEffect, useMemo, useState } from 'react'
import { CarFront, Check, ChevronLeft, ChevronRight, Construction, RefreshCw, Shield, Trash2, Users } from 'lucide-react'
import { toast } from 'sonner'
import { api } from '../../lib/api'
import { titleCase } from '../../lib/utils'
import PageHeading from '../../components/shared/PageHeading'
import { Button } from '../../components/ui/button'
import { Input, Label } from '../../components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../../components/ui/select'
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/card'
import { Badge, StatusBadge } from '../../components/ui/badge'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '../../components/ui/dialog'

const PAGE_SIZE = 25
const roles = ['STUDENT', 'FACULTY', 'PRINCIPAL', 'VISITOR']
const vehicleTypes = [
  { value: 'TWO_WHEELER', label: '2-wheelers' },
  { value: 'FOUR_WHEELER', label: '4-wheelers' },
]
const allocationRows = roles.flatMap(role => vehicleTypes.map(type => ({ role, vehicleType: type.value, count: 0 })))
const blankZone = { zoneName: '', description: '', allocations: allocationRows }
const slotStyles = {
  AVAILABLE: 'border-emerald-200 bg-white text-zinc-800 hover:border-emerald-400',
  RESERVED: 'border-zinc-950 bg-black text-white',
  OCCUPIED: 'border-zinc-700 bg-zinc-800 text-white',
  PRIORITY_RESERVED: 'border-indigo-950 bg-indigo-950 text-white hover:bg-indigo-900',
  MAINTENANCE: 'border-amber-300 bg-amber-50 text-amber-900',
  UNAVAILABLE: 'border-zinc-300 bg-zinc-100 text-zinc-500',
}
const slotStatus = slot => slot.registerStatus || slot.liveStatus || slot.operationalStatus || 'AVAILABLE'
const statusOrder = { OCCUPIED: 0, RESERVED: 1, PRIORITY_RESERVED: 2, AVAILABLE: 3, MAINTENANCE: 4, UNAVAILABLE: 5 }
const matchesStatusFilter = (slot, filter) => {
  const status = slotStatus(slot)
  if (filter === 'ALL') return true
  if (filter === 'UNAVAILABLE') return ['UNAVAILABLE', 'MAINTENANCE'].includes(status)
  return status === filter
}

export default function Parking() {
  const [zones, setZones] = useState([])
  const [slots, setSlots] = useState([])
  const [zoneFilter, setZoneFilter] = useState('ALL')
  const [statusFilter, setStatusFilter] = useState('ALL')
  const [selected, setSelected] = useState(null)
  const [loading, setLoading] = useState(true)
  const [refresh, setRefresh] = useState(0)
  const [pageIndex, setPageIndex] = useState(0)
  const [zoneOpen, setZoneOpen] = useState(false)
  const [deleteOpen, setDeleteOpen] = useState(false)
  const [zoneDeleteOpen, setZoneDeleteOpen] = useState(false)
  const [zoneToDelete, setZoneToDelete] = useState(null)
  const [zoneForm, setZoneForm] = useState(blankZone)
  const [busy, setBusy] = useState(false)
  const [deleteBusy, setDeleteBusy] = useState(false)
  const [zoneDeleteBusy, setZoneDeleteBusy] = useState(false)

  const load = async () => {
    setLoading(true)
    try {
      const [zoneRows, slotRows] = await Promise.all([api.zones(), api.slots()])
      setZones(zoneRows)
      setSlots(slotRows)
      setSelected(current => current ? slotRows.find(row => Number(row.slotId) === Number(current.slotId)) || null : null)
    } catch (error) {
      toast.error(error.message)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { load() }, [refresh])
  useEffect(() => { setPageIndex(0); setSelected(null) }, [zoneFilter, statusFilter])
  useEffect(() => {
    const timer = window.setInterval(() => {
      api.slots().then(slotRows => {
        setSlots(slotRows)
        setSelected(current => current ? slotRows.find(row => Number(row.slotId) === Number(current.slotId)) || null : null)
      }).catch(() => {})
    }, 10000)
    return () => window.clearInterval(timer)
  }, [])

  const visible = useMemo(
    () => slots
      .filter(row => zoneFilter === 'ALL' || String(row.zoneId) === zoneFilter)
      .filter(row => matchesStatusFilter(row, statusFilter))
      .sort((a, b) => (statusOrder[slotStatus(a)] ?? 99) - (statusOrder[slotStatus(b)] ?? 99) || String(a.slotNumber).localeCompare(String(b.slotNumber), undefined, { numeric: true })),
    [slots, zoneFilter, statusFilter],
  )
  const pageCount = Math.max(1, Math.ceil(visible.length / PAGE_SIZE))
  const safePageIndex = Math.min(pageIndex, pageCount - 1)
  useEffect(() => { setPageIndex(index => Math.min(index, pageCount - 1)) }, [pageCount])
  const pageSlots = visible.slice(safePageIndex * PAGE_SIZE, (safePageIndex + 1) * PAGE_SIZE)
  const totals = useMemo(() => {
    const statuses = slots.map(slotStatus)
    return {
      bays: slots.length,
      available: statuses.filter(status => status === 'AVAILABLE').length,
      reserved: statuses.filter(status => ['RESERVED', 'PRIORITY_RESERVED'].includes(status)).length,
      occupied: statuses.filter(status => status === 'OCCUPIED').length,
      maintenance: statuses.filter(status => ['MAINTENANCE', 'UNAVAILABLE'].includes(status)).length,
    }
  }, [slots])

  const setCount = (index, value) => setZoneForm(form => ({
    ...form,
    allocations: form.allocations.map((row, rowIndex) => rowIndex === index ? { ...row, count: value } : row),
  }))

  const createZone = async event => {
    event.preventDefault()
    const allocations = zoneForm.allocations.map(row => ({ ...row, count: Number(row.count || 0) }))
    if (!allocations.some(row => row.count > 0)) {
      toast.error('Allocate at least one bay across the role and vehicle categories.')
      return
    }
    setBusy(true)
    try {
      const result = await api.createZone({ ...zoneForm, allocations })
      toast.success(`${result.zoneCode} created. ${result.createdBays} bay numbers generated automatically.`)
      setZoneOpen(false)
      setZoneForm(blankZone)
      setZoneFilter(String(result.zoneId))
      setPageIndex(0)
      setRefresh(value => value + 1)
    } catch (error) {
      toast.error(error.message)
    } finally {
      setBusy(false)
    }
  }

  const updateStatus = async status => {
    if (!selected) return
    try {
      await api.updateSlotStatus(selected.slotId, status)
      toast.success(`${selected.slotNumber} updated.`)
      setRefresh(value => value + 1)
    } catch (error) {
      toast.error(error.message)
    }
  }

  const deleteSelectedSlot = async () => {
    if (!selected) return
    setDeleteBusy(true)
    try {
      const result = await api.deleteSlot(selected.slotId)
      toast.success(result?.message || `${selected.slotNumber} deleted from the parking inventory.`)
      setSelected(null)
      setDeleteOpen(false)
      setRefresh(value => value + 1)
    } catch (error) {
      toast.error(error.message)
    } finally {
      setDeleteBusy(false)
    }
  }

  const deleteZone = async () => {
    if (!zoneToDelete) return
    setZoneDeleteBusy(true)
    try {
      const result = await api.deleteZone(zoneToDelete.zoneId)
      toast.success(result?.message || `${zoneToDelete.zoneCode} deleted from the zone register.`)
      if (zoneFilter === String(zoneToDelete.zoneId)) setZoneFilter('ALL')
      setZoneDeleteOpen(false)
      setZoneToDelete(null)
      setSelected(null)
      setRefresh(value => value + 1)
    } catch (error) {
      toast.error(error.message)
    } finally {
      setZoneDeleteBusy(false)
    }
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

  return <div className="animate-fade-up admin-page admin-page--parking">
    <PageHeading
      eyebrow="CAPACITY / CAMPUS CONFIGURATION"
      title="Parking capacity planner"
      description="Create and maintain campus zones and numbered parking bays. Reserved bays are visibly locked while their booking is active or upcoming."
      actions={<>
        <Button variant="outline" onClick={() => setRefresh(value => value + 1)}><RefreshCw size={14}/>Refresh</Button>
        <Button onClick={() => setZoneOpen(true)}><Shield size={14}/>Create zone & allocate bays</Button>
      </>}
    />

    <div className="mb-5 grid grid-cols-2 gap-3 md:grid-cols-5">
      {[
        ['Total bays', totals.bays],
        ['Available', totals.available],
        ['Reserved', totals.reserved],
        ['Occupied', totals.occupied],
        ['Maintenance / closed', totals.maintenance],
      ].map(([label, value], index) => <div key={label} className={`rounded-2xl border p-4 ${index === 0 ? 'border-zinc-950 bg-zinc-950 text-white' : 'border-zinc-200 bg-white'}`}>
        <p className={`text-[11px] font-medium ${index === 0 ? 'text-zinc-400' : 'text-zinc-500'}`}>{label}</p>
        <p className="mt-2 font-display text-3xl font-semibold tabular-nums">{value}</p>
      </div>)}
    </div>

    <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_300px]">
      <Card className="overflow-hidden">
        <CardHeader className="gap-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <CardTitle>Parking bay register</CardTitle>
              <p className="mt-1 text-xs text-zinc-500">25 bays per page · 5 bays across × 5 rows on desktop.</p>
            </div>
            <div className="flex w-full flex-wrap gap-2 sm:w-auto">
              <div className="w-full sm:w-56">
                <Select value={zoneFilter} onValueChange={setZoneFilter}>
                  <SelectTrigger><SelectValue placeholder="Filter zone"/></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="ALL">All zones</SelectItem>
                    {zones.map(zone => <SelectItem key={zone.zoneId} value={String(zone.zoneId)}>{zone.zoneCode} · {zone.zoneName}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div className="w-full sm:w-48">
                <Select value={statusFilter} onValueChange={setStatusFilter}>
                  <SelectTrigger><SelectValue placeholder="Filter status"/></SelectTrigger>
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
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-x-4 gap-y-2">
              {[
                ['AVAILABLE', 'Available'], ['RESERVED', 'Reserved'], ['OCCUPIED', 'Occupied'],
                ['PRIORITY_RESERVED', 'Priority'], ['MAINTENANCE', 'Maintenance'], ['UNAVAILABLE', 'Unavailable'],
              ].map(([key, label]) => <span key={key} className="inline-flex items-center gap-2 text-[11px] font-medium text-zinc-600">
                <i className={`h-3.5 w-3.5 rounded border ${slotStyles[key]}`}/>{label}
              </span>)}
            </div>
            {pageControls}
          </div>
        </CardHeader>
        <CardContent>
          <div className="mb-3 flex items-center justify-between text-xs text-zinc-500">
            <span>{visible.length ? `Showing ${safePageIndex * PAGE_SIZE + 1}–${Math.min((safePageIndex + 1) * PAGE_SIZE, visible.length)} of ${visible.length} bays` : 'No bays match these filters'}</span>
            <span className="font-medium">Select a bay for operations</span>
          </div>
          {loading ? <div className="py-16 text-center text-sm text-zinc-400">Loading campus capacity…</div> : visible.length ? (
            <div key={safePageIndex} className="grid animate-fade-up grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-5">
              {pageSlots.map(slot => {
                const status = slotStatus(slot)
                const selectedSlot = Number(selected?.slotId) === Number(slot.slotId)
                return <button
                  key={slot.slotId}
                  type="button"
                  onClick={() => setSelected(slot)}
                  aria-label={`${slot.slotNumber}, ${titleCase(status)}`}
                  aria-pressed={selectedSlot}
                  className={`flex min-h-[104px] flex-col justify-between rounded-2xl border p-3 text-left shadow-sm transition duration-200 hover:-translate-y-0.5 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-900 focus-visible:ring-offset-2 ${slotStyles[status] || slotStyles.AVAILABLE} ${selectedSlot ? 'ring-2 ring-emerald-500 ring-offset-2' : ''}`}
                >
                  <span className="flex w-full items-center justify-between gap-2">
                    <span className={`rounded-md px-2 py-1 text-[9px] font-extrabold uppercase tracking-[.12em] ${status === 'OCCUPIED' ? 'bg-white/15 text-white' : status === 'RESERVED' ? 'bg-white/15 text-white' : status === 'AVAILABLE' ? 'bg-emerald-50 text-emerald-700' : 'bg-white/15 text-current'}`}>{status === 'AVAILABLE' ? 'AVAILABLE' : titleCase(status)}</span>
                    <CarFront size={17}/>
                  </span>
                  <span className="font-display text-sm font-bold tracking-tight">{slot.slotNumber}</span>
                  <span className="text-[11px] font-semibold tracking-wide">{slot.vehicleType === 'TWO_WHEELER' ? '2-WHEELER' : slot.vehicleType === 'FOUR_WHEELER' ? '4-WHEELER' : 'ANY VEHICLE'}</span>
                </button>
              })}
            </div>
          ) : <div className="py-16 text-center">
            <CarFront size={30} className="mx-auto mb-3 text-zinc-300"/>
            <p className="text-sm font-semibold text-zinc-800">{slots.length ? 'No bays match these filters' : 'No bays configured yet'}</p>
            <p className="mt-1 text-xs text-zinc-500">{slots.length ? 'Choose another status or zone, or clear the filters to see all bays.' : 'Create a zone and allocate capacities; bay labels are generated automatically.'}</p>
          </div>}
          {visible.length > PAGE_SIZE && <div className="mt-5 flex justify-end border-t border-zinc-100 pt-4">{pageControls}</div>}
        </CardContent>
      </Card>

      <div className="space-y-4">
        <Card>
          <CardHeader><CardTitle>Zone register</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            {zones.map(zone => <div key={zone.zoneId} className={`flex items-stretch gap-1 rounded-xl border p-1 transition ${String(zone.zoneId) === zoneFilter ? 'border-zinc-950 bg-zinc-950 text-white' : 'border-zinc-200 bg-white hover:border-zinc-400'}`}>
              <button type="button" onClick={() => setZoneFilter(String(zone.zoneId))} className="min-w-0 flex-1 rounded-lg p-2 text-left">
                <div className="flex items-start justify-between gap-2">
                  <div><p className="font-display text-[10px] font-bold tracking-[.12em] opacity-65">{zone.zoneCode}</p><p className="mt-1 text-sm font-semibold">{zone.zoneName}</p></div>
                  <Badge variant={String(zone.zoneId) === zoneFilter ? 'dark' : 'outline'}>{zone.slotCount} bays</Badge>
                </div>
                <div className="mt-2 flex items-center justify-between gap-2 text-[10px] opacity-65">
                  <span>{(zone.allowedRoles || []).map(role => role.slice(0, 3)).join(' / ')}</span>
                  <StatusBadge status={zone.isActive ? 'ACTIVE' : 'UNAVAILABLE'}/>
                </div>
              </button>
              <Button type="button" variant="ghost" size="icon-sm" aria-label={`Delete ${zone.zoneCode}`} title={`Delete ${zone.zoneCode}`} onClick={() => { setZoneToDelete(zone); setZoneDeleteOpen(true) }} className="self-start text-zinc-400 hover:text-red-600"><Trash2 size={14}/></Button>
            </div>)}
            {!zones.length && <p className="text-xs text-zinc-400">No campus zones yet.</p>}
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>Bay operations</CardTitle></CardHeader>
          <CardContent>
            {selected ? <>
              <div className={`rounded-2xl border p-4 ${slotStyles[slotStatus(selected)] || slotStyles.AVAILABLE}`}>
                <div className="flex items-center justify-between gap-2"><p className="font-display text-xl font-bold tracking-tight">{selected.slotNumber}</p><CarFront size={20}/></div>
                <p className="mt-2 text-xs font-medium opacity-80">{selected.zoneName} · {selected.vehicleType === 'TWO_WHEELER' ? 'Two-wheeler' : selected.vehicleType === 'FOUR_WHEELER' ? 'Four-wheeler' : 'Any vehicle'}</p>
                <p className="mt-2 text-xs opacity-90">Allocated to {selected.reservedForRole ? titleCase(selected.reservedForRole) : 'Shared campus capacity'}</p>
                <div className="mt-3"><StatusBadge status={slotStatus(selected)}/></div>
              </div>
              <div className="mt-4 space-y-2">
                <p className="text-[11px] font-bold uppercase tracking-wider text-zinc-500">Operational status</p>
                <Button className="w-full" variant="outline" size="sm" onClick={() => updateStatus('AVAILABLE')} disabled={selected.operationalStatus === 'AVAILABLE'}><Check size={14}/>Available</Button>
                <Button className="w-full" variant="outline" size="sm" onClick={() => updateStatus('MAINTENANCE')} disabled={selected.operationalStatus === 'MAINTENANCE'}><Construction size={14}/>Maintenance</Button>
                <Button className="w-full" variant="outline" size="sm" onClick={() => updateStatus('UNAVAILABLE')} disabled={selected.operationalStatus === 'UNAVAILABLE'}>Unavailable</Button>
                <div className="border-t border-zinc-100 pt-3">
                  <Button className="w-full" variant="destructive" size="sm" onClick={() => setDeleteOpen(true)}><Trash2 size={14}/>Delete this bay</Button>
                  <p className="mt-2 text-[10px] leading-5 text-zinc-500">Bays with reservation or priority-pass history are archived from active inventory so their records remain intact.</p>
                </div>
              </div>
            </> : <div className="py-8 text-center text-xs text-zinc-400">Select a bay to view its allocation and manage availability.</div>}
          </CardContent>
        </Card>

        <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-4">
          <div className="flex items-center gap-2"><Users size={16}/><p className="text-xs font-semibold">Daily allocation model</p></div>
          <p className="mt-2 text-[11px] leading-5 text-zinc-500">The physical bay inventory stays fixed. Reservations are time-window based, and booked bays remain visibly marked in the register until their allocation expires.</p>
        </div>
      </div>
    </div>

    <Dialog open={zoneOpen} onOpenChange={setZoneOpen}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>Create zone and generate bays</DialogTitle>
          <DialogDescription>Give the zone a name and choose how many spaces to reserve for each category. Zone code and bay numbers are generated by the system.</DialogDescription>
        </DialogHeader>
        <form onSubmit={createZone} className="space-y-4">
          <div><Label>Zone name</Label><Input value={zoneForm.zoneName} onChange={event => setZoneForm(form => ({ ...form, zoneName: event.target.value }))} placeholder="Main Campus Parking" required/></div>
          <div><Label>Description (optional)</Label><Input value={zoneForm.description} onChange={event => setZoneForm(form => ({ ...form, description: event.target.value }))} placeholder="Near the east academic block"/></div>
          <div className="overflow-hidden rounded-xl border border-zinc-200">
            <div className="grid grid-cols-[1fr_100px_100px] bg-zinc-950 px-3 py-3 text-[10px] font-bold uppercase tracking-wider text-white"><span>Allocation</span><span>2-wheelers</span><span>4-wheelers</span></div>
            {roles.map(role => <div key={role} className="grid grid-cols-[1fr_100px_100px] items-center gap-2 border-t border-zinc-100 px-3 py-3">
              <span className="text-sm font-semibold">{titleCase(role)}</span>
              {vehicleTypes.map(type => {
                const index = zoneForm.allocations.findIndex(row => row.role === role && row.vehicleType === type.value)
                return <Input key={type.value} type="number" min="0" max="500" value={zoneForm.allocations[index].count} onChange={event => setCount(index, event.target.value)} className="h-9 text-center" aria-label={`${role} ${type.label}`}/>
              })}
            </div>)}
          </div>
          <div className="flex items-center justify-between rounded-xl bg-zinc-50 p-3"><span className="text-xs text-zinc-500">Total bays to generate</span><span className="font-display text-xl font-semibold tabular-nums">{zoneForm.allocations.reduce((sum, row) => sum + Number(row.count || 0), 0)}</span></div>
          <div className="flex justify-end gap-2"><Button type="button" variant="outline" onClick={() => setZoneOpen(false)}>Cancel</Button><Button type="submit" disabled={busy}>{busy ? 'Generating…' : 'Create zone & generate bays'}</Button></div>
        </form>
      </DialogContent>
    </Dialog>

    <Dialog open={zoneDeleteOpen} onOpenChange={open => !zoneDeleteBusy && setZoneDeleteOpen(open)}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Delete {zoneToDelete?.zoneCode || 'this zone'}?</DialogTitle>
          <DialogDescription>This removes the zone and its unused bays from the inventory. If the zone has reservation or priority-pass history, it will be marked inactive so those records remain intact.</DialogDescription>
        </DialogHeader>
        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={() => setZoneDeleteOpen(false)} disabled={zoneDeleteBusy}>Cancel</Button>
          <Button type="button" variant="destructive" onClick={deleteZone} disabled={zoneDeleteBusy}>{zoneDeleteBusy ? 'Deleting…' : 'Delete zone'}</Button>
        </div>
      </DialogContent>
    </Dialog>

    <Dialog open={deleteOpen} onOpenChange={open => !deleteBusy && setDeleteOpen(open)}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Delete {selected?.slotNumber || 'this bay'}?</DialogTitle>
          <DialogDescription>This removes the bay from active inventory. If it has reservation or priority-pass history, it will be archived so those records remain intact.</DialogDescription>
        </DialogHeader>
        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={() => setDeleteOpen(false)} disabled={deleteBusy}>Cancel</Button>
          <Button type="button" variant="destructive" onClick={deleteSelectedSlot} disabled={deleteBusy}>{deleteBusy ? 'Deleting…' : 'Delete bay'}</Button>
        </div>
      </DialogContent>
    </Dialog>
  </div>
}
