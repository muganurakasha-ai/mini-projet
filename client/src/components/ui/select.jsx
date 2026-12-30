import * as SelectPrimitive from '@radix-ui/react-select'
import { Check, ChevronDown, ChevronUp } from 'lucide-react'
import { cn } from '../../lib/utils'

export const Select = SelectPrimitive.Root
export const SelectGroup = SelectPrimitive.Group
export const SelectValue = SelectPrimitive.Value

export function SelectTrigger({ className, children, ...props }) {
  return <SelectPrimitive.Trigger className={cn('flex h-10 w-full items-center justify-between rounded-xl border border-zinc-200 bg-white px-3 text-left text-sm text-zinc-800 shadow-sm outline-none transition hover:border-zinc-300 focus:ring-2 focus:ring-zinc-200 data-[placeholder]:text-zinc-400', className)} {...props}>
    {children}<SelectPrimitive.Icon><ChevronDown className="h-4 w-4 text-zinc-400" /></SelectPrimitive.Icon>
  </SelectPrimitive.Trigger>
}
export function SelectContent({ className, children, position = 'popper', ...props }) {
  return <SelectPrimitive.Portal><SelectPrimitive.Content position={position} className={cn('z-[100] max-h-72 min-w-[var(--radix-select-trigger-width)] overflow-hidden rounded-xl border border-zinc-200 bg-white p-1 shadow-xl data-[state=open]:animate-fade-up', className)} {...props}>
    <SelectPrimitive.ScrollUpButton className="flex h-6 items-center justify-center text-zinc-400"><ChevronUp className="h-4 w-4" /></SelectPrimitive.ScrollUpButton>
    <SelectPrimitive.Viewport className="p-0.5">{children}</SelectPrimitive.Viewport>
    <SelectPrimitive.ScrollDownButton className="flex h-6 items-center justify-center text-zinc-400"><ChevronDown className="h-4 w-4" /></SelectPrimitive.ScrollDownButton>
  </SelectPrimitive.Content></SelectPrimitive.Portal>
}
export function SelectItem({ className, children, ...props }) {
  return <SelectPrimitive.Item className={cn('relative flex cursor-pointer select-none items-center rounded-lg py-2 pl-8 pr-3 text-sm text-zinc-700 outline-none transition focus:bg-zinc-100 data-[disabled]:pointer-events-none data-[disabled]:opacity-40', className)} {...props}>
    <span className="absolute left-2.5 flex h-4 w-4 items-center justify-center"><SelectPrimitive.ItemIndicator><Check className="h-3.5 w-3.5" /></SelectPrimitive.ItemIndicator></span>
    <SelectPrimitive.ItemText>{children}</SelectPrimitive.ItemText>
  </SelectPrimitive.Item>
}
