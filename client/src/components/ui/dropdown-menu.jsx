import * as DropdownPrimitive from '@radix-ui/react-dropdown-menu'
import { cn } from '../../lib/utils'

export const DropdownMenu = DropdownPrimitive.Root
export const DropdownMenuTrigger = DropdownPrimitive.Trigger
export function DropdownMenuContent({ className, sideOffset = 8, ...props }) {
  return <DropdownPrimitive.Portal><DropdownPrimitive.Content sideOffset={sideOffset} className={cn('z-[100] min-w-48 rounded-xl border border-zinc-200 bg-white p-1.5 shadow-xl animate-fade-up', className)} {...props} /></DropdownPrimitive.Portal>
}
export function DropdownMenuItem({ className, ...props }) {
  return <DropdownPrimitive.Item className={cn('flex cursor-pointer items-center gap-2 rounded-lg px-3 py-2 text-xs text-zinc-700 outline-none transition focus:bg-zinc-100 data-[disabled]:pointer-events-none data-[disabled]:opacity-40', className)} {...props} />
}
export function DropdownMenuLabel({ className, ...props }) { return <DropdownPrimitive.Label className={cn('px-3 py-2 text-[10px] font-semibold uppercase tracking-wider text-zinc-400', className)} {...props} /> }
export function DropdownMenuSeparator({ className, ...props }) { return <DropdownPrimitive.Separator className={cn('my-1 h-px bg-zinc-100', className)} {...props} /> }
