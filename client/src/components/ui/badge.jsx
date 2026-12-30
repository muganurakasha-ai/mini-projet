import { cn } from '../../lib/utils'
const styles = {
  default: 'bg-zinc-100 text-zinc-700 border-zinc-200',
  success: 'bg-emerald-50 text-emerald-700 border-emerald-100',
  warning: 'bg-amber-50 text-amber-700 border-amber-100',
  danger: 'bg-red-50 text-red-700 border-red-100',
  info: 'bg-blue-50 text-blue-700 border-blue-100',
  dark: 'bg-zinc-900 text-white border-zinc-900',
}
export function Badge({ className, variant = 'default', children, dot = false, ...props }) {
  return <span className={cn('inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[10px] font-semibold tracking-wide', styles[variant] || styles.default, className)} {...props}>{dot && <span className="h-1.5 w-1.5 rounded-full bg-current" />}{children}</span>
}
export function StatusBadge({ status }) {
  const value = String(status || 'UNKNOWN').toUpperCase()
  const variant = ['ACTIVE','AVAILABLE','RESERVED','OCCUPIED','COMPLETED','SUCCESS','PAID'].includes(value) ? (value === 'AVAILABLE' || value === 'ACTIVE' || value === 'SUCCESS' || value === 'COMPLETED' || value === 'PAID' ? 'success' : 'info') : ['MAINTENANCE','UNPAID','BLOCKED','CANCELLED_NO_SHOW'].includes(value) ? 'warning' : ['CANCELLED','SUSPENDED','REVOKED','EXPIRED','OVERDUE'].includes(value) ? 'danger' : 'default'
  return <Badge variant={variant}>{value.replaceAll('_', ' ')}</Badge>
}
