import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowRight, CheckCircle2, Clock3, ShieldCheck } from 'lucide-react'
import { toast } from 'sonner'
import AuthFrame from './AuthFrame'
import { Button } from '../../components/ui/button'
import { Input, Label } from '../../components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../../components/ui/select'
import { authApi } from '../../lib/api'
import { useAuth } from '../../context/AuthContext'

const blank = {
  fullName: '', email: '', phone: '', department: '', institutionalId: '', role: 'STUDENT',
  hostName: '', visitPurpose: '', visitDate: '', password: '', confirmPassword: '',
}

export default function Register() {
  const [form, setForm] = useState(blank)
  const [busy, setBusy] = useState(false)
  const [pendingMessage, setPendingMessage] = useState('')
  const { acceptSession } = useAuth()
  const navigate = useNavigate()
  const set = (key, value) => setForm(previous => ({ ...previous, [key]: value }))

  const createAccount = async event => {
    event.preventDefault()
    if (form.password !== form.confirmPassword) return toast.error('Your passwords do not match.')
    setBusy(true)
    try {
      const result = await authApi.register(form)
      if (result.token && result.user) {
        acceptSession(result)
        toast.success(`Welcome to ParkWise, ${result.user.fullName.split(' ')[0]}.`)
        navigate('/customer', { replace: true })
        return
      }
      setPendingMessage(result.message || 'Your visitor request is waiting for campus administrator review.')
      toast.success('Visitor request submitted.')
    } catch (error) {
      toast.error(error.message)
    } finally {
      setBusy(false)
    }
  }

  return <AuthFrame eyebrow="NEW CAMPUS ACCOUNT">
    {!pendingMessage ? <>
      <div className="mb-7">
        <p className="mb-3 text-[10px] font-semibold uppercase tracking-[.2em] text-zinc-400">Get started</p>
        <h2 className="font-display text-3xl font-semibold tracking-[-.04em]">Create your account.</h2>
        <p className="mt-2 text-sm text-zinc-500">Students use a campus USN/roll number; faculty and the principal use their registered employee ID. Matching active identifiers are activated automatically. Visitors remain subject to host approval.</p>
      </div>
      <form onSubmit={createAccount} className="space-y-3.5">
        <div>
          <Label>Account category</Label>
          <Select value={form.role} onValueChange={value => set('role', value)}>
            <SelectTrigger><SelectValue placeholder="Select category" /></SelectTrigger>
            <SelectContent><SelectItem value="STUDENT">Student</SelectItem><SelectItem value="FACULTY">Faculty</SelectItem><SelectItem value="PRINCIPAL">Principal</SelectItem><SelectItem value="VISITOR">Visitor</SelectItem></SelectContent>
          </Select>
        </div>
        <div><Label>Full name</Label><Input value={form.fullName} onChange={event => set('fullName', event.target.value)} placeholder="Your full name" required /></div>
        {['STUDENT','FACULTY','PRINCIPAL'].includes(form.role) && <div>
          <Label>{form.role === 'STUDENT' ? 'Official USN / roll number' : 'Official employee / staff ID'}</Label>
          <Input value={form.institutionalId} onChange={event => set('institutionalId', event.target.value.toUpperCase())} placeholder={form.role === 'STUDENT' ? 'e.g. 2KL23BC001' : 'Enter your campus employee ID'} required />
          <p className="mt-1 text-[10px] text-zinc-400">This identifier must match an active entry in the campus institutional register. No programme name, semester or section is required.</p>
        </div>}
        {form.role === 'VISITOR' && <div className="space-y-3 rounded-xl border border-zinc-200 bg-zinc-50 p-4">
          <p className="text-xs font-semibold">Visit details</p>
          <div><Label>Campus host / person to meet</Label><Input value={form.hostName} onChange={event => set('hostName', event.target.value)} placeholder="Host name" required /></div>
          <div><Label>Purpose of visit</Label><Input value={form.visitPurpose} onChange={event => set('visitPurpose', event.target.value)} placeholder="Meeting, delivery, event…" required /></div>
          <div><Label>Visit date</Label><Input type="date" min={new Date().toISOString().slice(0, 10)} value={form.visitDate} onChange={event => set('visitDate', event.target.value)} required /></div>
          <p className="text-[10px] leading-5 text-zinc-500">Your account stays pending until an administrator approves the host and visit purpose.</p>
        </div>}
        {form.role !== 'VISITOR' && <div><Label>Department</Label><Input value={form.department} onChange={event => set('department', event.target.value)} placeholder="Your department / branch" required /></div>}
        <div className="grid gap-3 sm:grid-cols-2">
          <div><Label>Email address</Label><Input type="email" value={form.email} onChange={event => set('email', event.target.value)} placeholder="you@example.com" required /></div>
          <div><Label>Mobile number (contact only)</Label><Input type="tel" value={form.phone} onChange={event => set('phone', event.target.value)} placeholder="+91 98765 43210" required /></div>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <div><Label>Password</Label><Input type="password" value={form.password} onChange={event => set('password', event.target.value)} placeholder="At least 10 characters" minLength={10} autoComplete="new-password" required /></div>
          <div><Label>Confirm password</Label><Input type="password" value={form.confirmPassword} onChange={event => set('confirmPassword', event.target.value)} placeholder="Re-enter password" minLength={10} autoComplete="new-password" required /></div>
        </div>
        <div className="flex items-start gap-2 rounded-xl border border-zinc-200 bg-white p-3 text-[10px] leading-5 text-zinc-500">
          <ShieldCheck size={14} className="mt-0.5 shrink-0 text-zinc-700" />
          A matching active USN or employee ID activates the selected campus account category. The register stores only the identifier and category; you provide your own contact details. Phone is not OTP-verified.
        </div>
        <Button type="submit" className="mt-2 h-11 w-full" disabled={busy}>{busy ? 'Creating account…' : 'Create account'} <ArrowRight size={15} /></Button>
      </form>
      <p className="mt-6 text-center text-xs text-zinc-500">Already registered? <Link to="/login" className="font-semibold text-zinc-950 underline underline-offset-4">Sign in</Link></p>
    </> : <div className="text-center">
      <div className="mx-auto mb-5 flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-50 text-amber-700"><Clock3 size={26} /></div>
      <h2 className="font-display text-3xl font-semibold">Request submitted.</h2>
      <p className="mt-3 text-sm leading-6 text-zinc-500">{pendingMessage}</p>
      <p className="mt-4 rounded-xl border border-zinc-200 bg-zinc-50 p-4 text-xs leading-5 text-zinc-600">You can sign in after the campus administrator approves your visitor request.</p>
      <Button asChild className="mt-7 w-full"><Link to="/login">Return to sign in <CheckCircle2 size={15} /></Link></Button>
    </div>}
  </AuthFrame>
}
