import { useEffect, useState } from 'react'
import { Bell, CheckCheck, Inbox } from 'lucide-react'
import { toast } from 'sonner'
import { customerApi } from '../../lib/api'
import { formatDate } from '../../lib/utils'
import PageHeading from '../../components/shared/PageHeading'
import { Button } from '../../components/ui/button'
import { Card, CardContent } from '../../components/ui/card'
import { Badge } from '../../components/ui/badge'

export default function CustomerNotifications() {
  const [items,setItems]=useState([]); const [busy,setBusy]=useState(false)
  const load=()=>customerApi.notifications().then(setItems).catch(e=>toast.error(e.message))
  useEffect(()=>{load()},[])
  const markOne=async id=>{try{await customerApi.readNotification(id);setItems(items=>items.map(x=>x.notificationId===id?{...x,isRead:1}:x))}catch(e){toast.error(e.message)}}
  const markAll=async()=>{setBusy(true);try{await customerApi.readAllNotifications();setItems(items=>items.map(x=>({...x,isRead:1})));toast.success('All notifications marked as read.')}catch(e){toast.error(e.message)}finally{setBusy(false)}}
  const unread=items.filter(x=>!x.isRead).length
  return <div className="animate-fade-up customer-page customer-page--notifications"><PageHeading eyebrow="CUSTOMER / UPDATES" title="Notifications" description="Booking decisions, permit updates and reservation lifecycle notices." actions={<Button variant="outline" disabled={!unread||busy} onClick={markAll}><CheckCheck size={14}/>Mark all read</Button>}/>
    <div className="mb-4 flex items-center gap-2 text-xs text-zinc-500"><Bell size={14}/>{unread} unread · {items.length} total</div>
    <div className="space-y-2">{items.map(item=><Card key={item.notificationId} className={item.isRead?'opacity-75':''}><CardContent className="flex items-start gap-3 p-4"><div className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${item.isRead?'bg-zinc-100 text-zinc-500':'bg-zinc-950 text-white'}`}><Inbox size={16}/></div><div className="min-w-0 flex-1"><div className="flex flex-wrap items-center gap-2"><p className="text-xs font-semibold">{item.title}</p>{!item.isRead&&<Badge variant="info">New</Badge>}</div><p className="mt-1 text-[11px] leading-5 text-zinc-500">{item.message}</p><p className="mt-2 text-[9px] text-zinc-400">{formatDate(item.createdAt,{day:'2-digit',month:'short',year:'numeric'})}</p></div>{!item.isRead&&<Button size="sm" variant="ghost" onClick={()=>markOne(item.notificationId)}>Mark read</Button>}</CardContent></Card>)}{items.length===0&&<Card className="p-12 text-center"><Bell size={26} className="mx-auto mb-3 text-zinc-300"/><p className="text-sm font-semibold">You're all caught up</p><p className="mt-1 text-xs text-zinc-500">System notifications will appear here.</p></Card>}</div>
  </div>
}
