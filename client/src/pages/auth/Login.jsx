import { useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { ArrowRight, Eye, EyeOff, Fingerprint, LockKeyhole, Mail, ShieldCheck, UserRound } from 'lucide-react'
import { toast } from 'sonner'
import AuthFrame from './AuthFrame'
import { Button } from '../../components/ui/button'
import { Input, Label } from '../../components/ui/input'
import { useAuth } from '../../context/AuthContext'
import { authApi } from '../../lib/api'

export default function Login() {
  const [mode, setMode] = useState('CUSTOMER')
  const [identifier, setIdentifier] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [loading, setLoading] = useState(false)
  const { acceptSession } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()

  const submit = async event => {
    event.preventDefault()
    setLoading(true)
    try {
      const result = await authApi.login({ identifier, password, mode })
      acceptSession(result)
      toast.success(`Welcome back, ${result.user.fullName.split(' ')[0]}.`)
      navigate(result.user.role === 'ADMIN' ? '/' : '/customer', { replace: true })
    } catch (error) { toast.error(error.message) }
    finally { setLoading(false) }
  }

  return <AuthFrame eyebrow={mode === 'ADMIN' ? 'ADMINISTRATOR ACCESS' : 'MEMBER ACCESS'}>
    <div className="mb-8">
      <p className="mb-3 text-[10px] font-semibold uppercase tracking-[.2em] text-zinc-400">Welcome to ParkWise</p>
      <h2 className="font-display text-3xl font-semibold tracking-[-.04em]">Sign in to continue.</h2>
      <p className="mt-2 text-sm text-zinc-500">Access your campus parking workspace securely.</p>
    </div>
    <div className="mb-6 grid grid-cols-2 rounded-xl border border-zinc-200 bg-zinc-100 p-1">
      <button type="button" onClick={() => setMode('CUSTOMER')} className={`flex h-10 items-center justify-center gap-2 rounded-lg text-xs font-semibold transition ${mode === 'CUSTOMER' ? 'bg-white text-zinc-950 shadow-sm' : 'text-zinc-500 hover:text-zinc-900'}`}><UserRound size={14} /> Customer</button>
      <button type="button" onClick={() => setMode('ADMIN')} className={`flex h-10 items-center justify-center gap-2 rounded-lg text-xs font-semibold transition ${mode === 'ADMIN' ? 'bg-zinc-950 text-white shadow-sm' : 'text-zinc-500 hover:text-zinc-900'}`}><ShieldCheck size={14} /> Administrator</button>
    </div>
    <form onSubmit={submit} className="space-y-4">
      <div><Label>{mode === 'ADMIN' ? 'Administrator username' : 'Email, phone or institutional ID'}</Label><div className="relative"><Fingerprint size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400"/><Input value={identifier} onChange={event => setIdentifier(event.target.value)} placeholder={mode === 'ADMIN' ? 'Enter admin username' : 'name@campus.edu / roll number'} className="h-11 pl-10" autoComplete="username" required /></div></div>
      <div><div className="mb-1.5 flex items-center justify-between"><Label className="mb-0">Password</Label>{mode === 'CUSTOMER' && <Link to="/forgot-password" className="text-[10px] font-semibold text-zinc-600 hover:text-zinc-950">Forgot password?</Link>}</div><div className="relative"><LockKeyhole size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400"/><Input type={showPassword ? 'text' : 'password'} value={password} onChange={event => setPassword(event.target.value)} className="h-11 pl-10 pr-11" placeholder="Enter your password" autoComplete="current-password" required/><button type="button" onClick={() => setShowPassword(value => !value)} className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-800" aria-label={showPassword ? 'Hide password' : 'Show password'}>{showPassword ? <EyeOff size={16}/> : <Eye size={16}/>}</button></div></div>
      <Button type="submit" className="mt-2 h-11 w-full rounded-xl" disabled={loading}>{loading ? 'Signing in...' : mode === 'ADMIN' ? 'Open administration' : 'Sign in'} <ArrowRight size={15}/></Button>
    </form>
    {mode === 'CUSTOMER' ? <p className="mt-6 text-center text-xs text-zinc-500">New to campus parking? <Link to="/register" className="font-semibold text-zinc-950 underline underline-offset-4">Create an account</Link></p> : <div className="mt-6 flex items-start gap-2 rounded-xl border border-zinc-200 bg-white p-3 text-[10px] leading-5 text-zinc-500"><ShieldCheck size={15} className="mt-0.5 shrink-0 text-zinc-800"/>Administrator access is limited to the credentials configured by the system administrator. Customer accounts cannot enter this workspace.</div>}
  </AuthFrame>
}
