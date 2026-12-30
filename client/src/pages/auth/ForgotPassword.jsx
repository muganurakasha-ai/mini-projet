import { Link } from 'react-router-dom'
import { ArrowLeft, KeyRound, ShieldCheck } from 'lucide-react'
import AuthFrame from './AuthFrame'
import { Button } from '../../components/ui/button'

export default function ForgotPassword(){
 return <AuthFrame eyebrow="ACCOUNT RECOVERY"><div className="mb-8"><div className="mb-4 flex h-11 w-11 items-center justify-center rounded-xl bg-zinc-950 text-white"><KeyRound size={18}/></div><p className="mb-2 text-[10px] font-semibold uppercase tracking-[.2em] text-zinc-400">Campus-assisted recovery</p><h2 className="font-display text-3xl font-semibold tracking-[-.04em]">Recover your account.</h2><p className="mt-3 text-sm leading-6 text-zinc-500">This campus deployment does not use SMS OTP or automated email reset links. Contact the campus IT administrator with your institutional ID and request an identity-checked password reset.</p></div><div className="rounded-xl border border-zinc-200 bg-zinc-50 p-4 text-[11px] leading-6 text-zinc-600"><div className="flex items-center gap-2 text-xs font-semibold text-zinc-900"><ShieldCheck size={14}/>Account protection</div><p className="mt-2">For security, ParkWise does not send reset codes to unverified phone numbers or create an approval queue. The administrator can reset an account through the secure server-side administration command.</p></div><Button asChild className="mt-6 w-full"><Link to="/login"><ArrowLeft size={14}/>Back to sign in</Link></Button></AuthFrame>
}
