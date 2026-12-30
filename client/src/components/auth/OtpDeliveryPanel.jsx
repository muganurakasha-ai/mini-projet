import { useEffect, useMemo, useState } from 'react'
import { CheckCircle2, Clock3, MailCheck, RefreshCw, ShieldCheck } from 'lucide-react'
import { Button } from '../ui/button'

function formatClock(totalSeconds) {
  const value = Math.max(0, Number(totalSeconds) || 0)
  const minutes = Math.floor(value / 60)
  const seconds = value % 60
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`
}

function maskPhone(value) {
  const digits = String(value || '').replace(/\D/g, '')
  if (digits.length < 7) return value || 'your registered number'
  const country = digits.length > 10 ? `+${digits.slice(0, digits.length - 10)} ` : ''
  return `${country}••••• ${digits.slice(-4)}`
}

/** Shared OTP delivery status, expiry countdown and server-backed resend control. */
export default function OtpDeliveryPanel({
  phone,
  expiresInSeconds = 300,
  resendAfterSeconds = 60,
  deliveryKey = 0,
  deliveryAccepted = true,
  deliveryMode = 'confirmed',
  onResend,
  resending = false,
  note = 'Never share a verification code with anyone, including campus staff.',
}) {
  const initial = useMemo(() => ({
    expiry: deliveryAccepted || deliveryMode === 'conditional' ? Math.max(0, Number(expiresInSeconds) || 0) : 0,
    resend: Math.max(0, Number(resendAfterSeconds) || 0),
  }), [deliveryAccepted, deliveryMode, expiresInSeconds, resendAfterSeconds, deliveryKey])
  const [expiryRemaining, setExpiryRemaining] = useState(initial.expiry)
  const [resendRemaining, setResendRemaining] = useState(initial.resend)

  useEffect(() => {
    setExpiryRemaining(initial.expiry)
    setResendRemaining(initial.resend)
    const timer = window.setInterval(() => {
      setExpiryRemaining(value => Math.max(0, value - 1))
      setResendRemaining(value => Math.max(0, value - 1))
    }, 1000)
    return () => window.clearInterval(timer)
  }, [deliveryKey, initial])

  const expired = (deliveryAccepted || deliveryMode === 'conditional') && expiryRemaining <= 0
  const conditional = deliveryMode === 'conditional'
  const heading = conditional ? 'Check your messages' : deliveryAccepted ? 'Verification message requested' : 'SMS delivery needs attention'
  return (
    <section className="rounded-2xl border border-zinc-200 bg-gradient-to-br from-white to-zinc-50 p-4 shadow-sm" aria-live="polite">
      <div className="flex items-start gap-3">
        <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${deliveryAccepted ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'}`}>
          {deliveryAccepted ? <MailCheck size={18}/> : <RefreshCw size={18}/>}
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-xs font-semibold text-zinc-900">{heading}</p>
          <p className="mt-1 text-[11px] leading-5 text-zinc-500">
            {conditional
              ? <>If <strong className="font-semibold text-zinc-800">{maskPhone(phone)}</strong> belongs to an active ParkWise customer account, a password-recovery code has been requested. For privacy, we do not confirm whether a number is registered.</>
              : deliveryAccepted
                ? <>MSG91 accepted the OTP request for <strong className="font-semibold text-zinc-800">{maskPhone(phone)}</strong>. Check your SMS inbox.</>
                : <>The last SMS request was not accepted. You can request another code when the cooldown ends.</>}
          </p>
        </div>
        {(deliveryAccepted || conditional) && <CheckCircle2 size={16} className="mt-1 shrink-0 text-emerald-600"/>}
      </div>
      <div className="mt-4 grid grid-cols-2 gap-2">
        <div className="rounded-xl border border-zinc-200 bg-white px-3 py-2.5">
          <div className="flex items-center gap-1.5 text-[9px] font-semibold uppercase tracking-wider text-zinc-400"><Clock3 size={11}/> Code expiry</div>
          <p className={`mt-1 font-mono text-base font-semibold ${expired ? 'text-rose-600' : 'text-zinc-900'}`}>{deliveryAccepted || conditional ? (expired ? 'Expired' : formatClock(expiryRemaining)) : 'Not sent'}</p>
        </div>
        <div className="rounded-xl border border-zinc-200 bg-white px-3 py-2.5">
          <div className="flex items-center gap-1.5 text-[9px] font-semibold uppercase tracking-wider text-zinc-400"><RefreshCw size={10}/> Resend available</div>
          <p className="mt-1 font-mono text-base font-semibold text-zinc-900">{resendRemaining > 0 ? formatClock(resendRemaining) : 'Now'}</p>
        </div>
      </div>
      <div className="mt-3 flex items-start gap-2 text-[10px] leading-5 text-zinc-500">
        <ShieldCheck size={13} className="mt-0.5 shrink-0 text-zinc-600"/>
        <p>{note} The code is single-use and expires according to the campus verification policy.</p>
      </div>
      {onResend && (
        <div className="mt-3 flex justify-end">
          <Button type="button" size="sm" variant="outline" disabled={resending || resendRemaining > 0} onClick={onResend}>
            <RefreshCw size={13}/>{resending ? 'Requesting…' : 'Resend code'}
          </Button>
        </div>
      )}
    </section>
  )
}
