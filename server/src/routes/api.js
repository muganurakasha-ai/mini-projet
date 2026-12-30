import { Router } from 'express'
import { rankWithPython } from '../services/engine.js'
import * as mysqlRepo from '../services/mysqlRepository.js'
import { requireAdmin } from '../middleware/auth.js'
import { query } from '../db.js'

const router = Router()
router.use(requireAdmin)
const asyncRoute = fn => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next)
const int = value => Number.parseInt(value, 10)

router.get('/overview', asyncRoute(async (req,res)=>res.json(await mysqlRepo.getMysqlOverview())))
router.get('/users', asyncRoute(async (req,res)=>res.json(await mysqlRepo.listUsers())))
router.get('/vehicles', asyncRoute(async (req,res)=>res.json(await mysqlRepo.listVehicles(req.query))))
router.get('/zones', asyncRoute(async (req,res)=>res.json(await mysqlRepo.listZones())))
router.get('/slots', asyncRoute(async (req,res)=>res.json(await mysqlRepo.listSlots(req.query))))
router.get('/reservations', asyncRoute(async (req,res)=>res.json(await mysqlRepo.listReservations(req.query))))
router.get('/rules', asyncRoute(async (req,res)=>res.json(await mysqlRepo.listRules())))
router.put('/rules/:ruleKey', asyncRoute(async (req,res)=>{
  const {value}=req.body||{}
  if(value===undefined||value===null||String(value).trim()==='')return res.status(400).json({message:'A rule value is required.'})
  res.json(await mysqlRepo.updateRuleMySQL(req.params.ruleKey,value,req.user.userId))
}))
router.get('/violations', asyncRoute(async (req,res)=>res.json(await mysqlRepo.listViolations())))
router.get('/audit', asyncRoute(async (req,res)=>res.json(await mysqlRepo.listAudit())))
router.get('/notifications', asyncRoute(async (req,res)=>res.json(await mysqlRepo.listNotifications())))
router.put('/notifications/read-all', asyncRoute(async (req,res)=>{ await query(`UPDATE notifications SET is_read=1 WHERE is_read=0`); res.json({updated:true}) }))
router.get('/analytics', asyncRoute(async (req,res)=>{
  const [overview,violations,reservations]=await Promise.all([mysqlRepo.getMysqlOverview(),mysqlRepo.listViolations(),mysqlRepo.listReservations({})])
  res.json({
    stats:overview.stats,
    occupancyTrend:overview.occupancyTrend,
    zones:overview.zones,
    reservationMix:['STUDENT','FACULTY','PRINCIPAL','VISITOR'].map(role=>({name:role.replaceAll('_',' '),value:reservations.filter(r=>r.role===role).length})),
    violationMix:['OVERSTAY','NO_SHOW','UNAUTHORIZED_ZONE','UNAUTHORIZED_VEHICLE'].map(name=>({name:name.replaceAll('_',' '),value:violations.filter(v=>v.violationType===name).length})),
  })
}))
router.get('/recommendations', asyncRoute(async (req,res)=>{
  const role=String(req.query.role||'STUDENT').toUpperCase()
  const zoneFilter=req.query.zoneId?int(req.query.zoneId):null
  const userId=req.query.userId?int(req.query.userId):null
  const vehicleId=req.query.vehicleId?int(req.query.vehicleId):null
  const [zones,slots,users,vehicles]=await Promise.all([mysqlRepo.listZones(),mysqlRepo.listSlots({}),mysqlRepo.listUsers(),mysqlRepo.listVehicles()])
  const user=users.find(x=>Number(x.userId)===userId)
  const vehicle=vehicles.find(x=>Number(x.vehicleId)===vehicleId)
  if(vehicle&&userId&&Number(vehicle.userId)!==userId)return res.status(400).json({message:'The selected vehicle is not registered to this campus user.'})
  const zoneMap=new Map(zones.map(z=>[Number(z.zoneId),z]))
  const candidates=slots.filter(slot=>{
    const zone=zoneMap.get(Number(slot.zoneId))
    if(!zone?.isActive||slot.operationalStatus!=='AVAILABLE')return false
    if(zoneFilter&&Number(slot.zoneId)!==zoneFilter)return false
    if(zone.allowedRoles?.length&&!zone.allowedRoles.includes(role))return false
    if(slot.isAccessible&&!user?.accessibilityApproved)return false
    if(vehicle&&!(slot.vehicleType===vehicle.vehicleType||slot.vehicleType==='ANY'||slot.isAccessible&&user?.accessibilityApproved))return false
    return true
  })
  res.json(await rankWithPython(candidates,{vehicleType:vehicle?.vehicleType,role,accessibilityRequired:Boolean(user?.accessibilityApproved)}))
}))
router.delete('/reservations/:id', asyncRoute(async (req,res)=>res.json(await mysqlRepo.cancelReservationMySQL(req.params.id,req.user.userId,req.body?.reason))))
router.get('/gate/pending', asyncRoute(async (req,res)=>res.json(await mysqlRepo.listPendingGatePasses())))
router.post('/gate/lookup', asyncRoute(async (req,res)=>{
  const value=String(req.body?.value||'').trim()
  if(!value)return res.status(400).json({message:'Enter a reservation code, QR token or vehicle plate.'})
  const rows=await mysqlRepo.mysqlGateLookup(value)
  if(!rows.length)return res.status(404).json({message:'No active or historical campus parking record matched that credential.'})
  await query(`INSERT INTO gate_events (actor_user_id,event_type,scanned_value,result,notes) VALUES (?,'LOOKUP',?,'INFO','Gate terminal credential lookup')`,[req.user.userId,value.slice(0,100)])
  res.json(rows)
}))
router.post('/gate/check-in', asyncRoute(async (req,res)=>{
  const reservationId=int(req.body?.reservationId)
  if(!reservationId)return res.status(400).json({message:'A valid reservation is required.'})
  res.json(await mysqlRepo.mysqlCheckIn(reservationId,req.user.userId))
}))
router.post('/gate/check-out',(req,res)=>res.status(410).json({message:'Manual checkout is not supported. Customers may declare an exit; reservation rights are released only by the configured end time and clearance schedule.'}))
router.put('/zones/:id/status', asyncRoute(async (req,res)=>res.json(await mysqlRepo.updateZoneStatusMySQL(req.params.id,Boolean(req.body?.isActive),req.user.userId))))
router.put('/slots/:id/status', asyncRoute(async (req,res)=>{
  const status=String(req.body?.status||'').toUpperCase()
  if(!['AVAILABLE','MAINTENANCE','UNAVAILABLE'].includes(status))return res.status(400).json({message:'Choose Available, Maintenance or Unavailable.'})
  res.json(await mysqlRepo.updateSlotStatusMySQL(req.params.id,status,req.user.userId))
}))

export default router
