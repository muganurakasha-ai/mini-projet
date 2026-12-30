import * as DialogPrimitive from '@radix-ui/react-dialog'
import { X } from 'lucide-react'
import { cn } from '../../lib/utils'

export const Dialog = DialogPrimitive.Root
export const DialogTrigger = DialogPrimitive.Trigger
export const DialogClose = DialogPrimitive.Close

/**
 * Shared modal surface for every create/edit/review dialog in ParkWise.
 * Positioning is handled by .pw-dialog-content in styles.css. Its entrance
 * animation only changes opacity, never transform, so it cannot cancel the
 * translate(-50%, -50%) centering. Long forms scroll inside the modal on
 * shorter screens instead of being clipped by the viewport.
 */
export function DialogContent({ className, children, ...props }) {
  return <DialogPrimitive.Portal>
    <DialogPrimitive.Overlay className="pw-dialog-overlay fixed inset-0" />
    <DialogPrimitive.Content
      className={cn('pw-dialog-content w-[calc(100vw-2rem)] max-w-xl rounded-2xl border border-zinc-200 bg-white p-6 shadow-2xl outline-none', className)}
      {...props}
    >
      {children}
      <DialogPrimitive.Close
        className="absolute right-4 top-4 rounded-md p-1 text-zinc-400 transition hover:bg-zinc-100 hover:text-zinc-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900"
        aria-label="Close dialog"
      >
        <X size={17} />
      </DialogPrimitive.Close>
    </DialogPrimitive.Content>
  </DialogPrimitive.Portal>
}

export function DialogHeader({ className, ...props }) {
  return <div className={cn('mb-5 space-y-1.5 pr-7', className)} {...props} />
}

export function DialogTitle({ className, ...props }) {
  return <DialogPrimitive.Title className={cn('font-display text-xl font-semibold tracking-tight', className)} {...props} />
}

export function DialogDescription({ className, ...props }) {
  return <DialogPrimitive.Description className={cn('text-sm leading-relaxed text-zinc-500', className)} {...props} />
}
