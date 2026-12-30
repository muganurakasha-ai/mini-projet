import { Inbox } from 'lucide-react'
export function EmptyState({ title = 'Nothing to show yet', description = 'Data will appear here when records are available.' }) {
  return <div className="flex flex-col items-center justify-center py-12 text-center"><span className="mb-3 flex h-11 w-11 items-center justify-center rounded-xl bg-zinc-100 text-zinc-500"><Inbox size={19} /></span><p className="text-sm font-medium text-zinc-800">{title}</p><p className="mt-1 max-w-xs text-xs text-zinc-500">{description}</p></div>
}
