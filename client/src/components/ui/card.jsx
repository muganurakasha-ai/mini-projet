import { cn } from '../../lib/utils'
export function Card({ className, ...props }) { return <div className={cn('rounded-2xl border border-zinc-200/80 bg-white text-zinc-950 shadow-soft', className)} {...props} /> }
export function CardHeader({ className, ...props }) { return <div className={cn('flex flex-col gap-1.5 p-5 pb-3', className)} {...props} /> }
export function CardTitle({ className, ...props }) { return <h3 className={cn('font-display text-[15px] font-semibold tracking-tight text-zinc-950', className)} {...props} /> }
export function CardDescription({ className, ...props }) { return <p className={cn('text-xs leading-relaxed text-zinc-500', className)} {...props} /> }
export function CardContent({ className, ...props }) { return <div className={cn('p-5 pt-2', className)} {...props} /> }
export function CardFooter({ className, ...props }) { return <div className={cn('flex items-center p-5 pt-0', className)} {...props} /> }
