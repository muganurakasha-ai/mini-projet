import { useEffect, useState } from 'react'
import { KeyRound, Save, ShieldCheck, UserRound, Phone } from 'lucide-react'
import { toast } from 'sonner'
import { authApi } from '../../lib/api'
import { useAuth } from '../../context/AuthContext'
import PageHeading from '../../components/shared/PageHeading'
import { Button } from '../../components/ui/button'
import { Input, Label } from '../../components/ui/input'
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/card'
import { Badge } from '../../components/ui/badge'

export default function Profile({ admin = false }) {
  const { user, setUser, refreshUser } = useAuth()
  const [form, setForm] = useState({ fullName: '', email: '', department: '' })
  const [password, setPassword] = useState({ currentPassword: '', newPassword: '', confirmPassword: '' })
  const [phoneForm, setPhoneForm] = useState({ phone: '', currentPassword: '' })
  const [saving, setSaving] = useState(false)
  const [phoneSaving, setPhoneSaving] = useState(false)

  useEffect(() => {
    if (user) {
      setForm({ fullName: user.fullName || '', email: user.email || '', department: user.department || '' })
      setPhoneForm(previous => ({ ...previous, phone: user.phone || '' }))
    }
  }, [user])

  const save = async event => {
    event.preventDefault()
    setSaving(true)
    try {
      const result = await authApi.updateProfile(form)
      setUser(result.user)
      toast.success('Profile information updated.')
    } catch (error) {
      toast.error(error.message)
    } finally {
      setSaving(false)
    }
  }

  const savePhone = async event => {
    event.preventDefault()
    setPhoneSaving(true)
    try {
      const result = await authApi.updatePhone(phoneForm)
      setUser(result.user)
      setPhoneForm({ phone: result.user.phone || '', currentPassword: '' })
      toast.success(result.message)
    } catch (error) {
      toast.error(error.message)
    } finally {
      setPhoneSaving(false)
    }
  }

  const changePassword = async event => {
    event.preventDefault()
    if (password.newPassword !== password.confirmPassword) return toast.error('The new passwords do not match.')
    setSaving(true)
    try {
      await authApi.changePassword({ currentPassword: password.currentPassword, newPassword: password.newPassword })
      setPassword({ currentPassword: '', newPassword: '', confirmPassword: '' })
      await refreshUser()
      toast.success('Password changed successfully.')
    } catch (error) {
      toast.error(error.message)
    } finally {
      setSaving(false)
    }
  }

  return <div className="animate-fade-up">
    <PageHeading eyebrow={admin ? 'ADMINISTRATOR / SECURITY' : 'CUSTOMER / ACCOUNT'} title="Profile & security" description="Manage the account information attached to your campus identity." />
    <div className="grid gap-4 xl:grid-cols-[.8fr_1.2fr]">
      <div className="space-y-4">
        <Card><CardContent className="p-5">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-zinc-950 text-white"><UserRound size={22} /></div>
          <h2 className="mt-4 font-display text-xl font-semibold">{user?.fullName}</h2>
          <p className="mt-1 text-xs text-zinc-500">{user?.email}</p>
          <div className="mt-4 flex flex-wrap gap-2"><Badge variant="dark">{user?.role}</Badge><Badge variant="success">{user?.accountStatus}</Badge></div>
          <div className="mt-5 space-y-3 border-t border-zinc-100 pt-4 text-xs">
            <div className="flex justify-between gap-3"><span className="text-zinc-400">Institutional ID</span><span className="font-mono font-semibold">{user?.institutionalId || 'Not assigned'}</span></div>
            <div className="flex justify-between gap-3"><span className="text-zinc-400">Contact number</span><span className="font-medium">{user?.phone || 'Not set'}</span></div>
            <div className="flex justify-between gap-3"><span className="text-zinc-400">Identity source</span><span className="font-medium">Campus roster / admin assignment</span></div>
          </div>
        </CardContent></Card>
        <div className="rounded-xl border border-zinc-200 bg-white p-4">
          <div className="flex items-start gap-3"><ShieldCheck size={16} className="mt-0.5 text-zinc-700" /><div><p className="text-xs font-semibold">Identity protection</p><p className="mt-1 text-[10px] leading-5 text-zinc-500">Your role and institutional ID are managed by campus administration. Contact-number changes require your current password. Student registration is matched against the approved campus roster.</p></div></div>
        </div>
      </div>

      <div className="space-y-4">
        <Card><CardHeader><CardTitle>Personal information</CardTitle></CardHeader><CardContent>
          <form onSubmit={save} className="space-y-4">
            <div><Label>Full name</Label><Input value={form.fullName} onChange={event => setForm({ ...form, fullName: event.target.value })} required /></div>
            <div><Label>Email address</Label><Input type="email" value={form.email} onChange={event => setForm({ ...form, email: event.target.value })} required /></div>
            <div><Label>Department</Label><Input value={form.department} onChange={event => setForm({ ...form, department: event.target.value })} placeholder="Department / school" /></div>
            <div className="flex justify-end"><Button type="submit" disabled={saving}><Save size={14} />Save changes</Button></div>
          </form>
        </CardContent></Card>

        <Card><CardHeader><CardTitle>Update contact number</CardTitle><p className="text-xs text-zinc-500">Confirm the contact-number change with your current account password.</p></CardHeader><CardContent>
          <form onSubmit={savePhone} className="space-y-3">
            <div><Label>Current mobile number</Label><Input value={user?.phone || 'Not set'} readOnly className="bg-zinc-50 text-zinc-500" /></div>
            <div><Label>New mobile number</Label><Input type="tel" value={phoneForm.phone} onChange={event => setPhoneForm({ ...phoneForm, phone: event.target.value })} placeholder="+91 98765 43210" required /></div>
            <div><Label>Current password</Label><Input type="password" autoComplete="current-password" value={phoneForm.currentPassword} onChange={event => setPhoneForm({ ...phoneForm, currentPassword: event.target.value })} required /></div>
            <div className="flex justify-end"><Button type="submit" disabled={phoneSaving}><Phone size={14} />{phoneSaving ? 'Updating…' : 'Update contact number'}</Button></div>
          </form>
        </CardContent></Card>

        <Card><CardHeader><CardTitle>Change password</CardTitle><p className="text-xs text-zinc-500">Use a strong password of at least 10 characters.</p></CardHeader><CardContent>
          <form onSubmit={changePassword} className="space-y-4">
            <div><Label>Current password</Label><Input type="password" autoComplete="current-password" value={password.currentPassword} onChange={event => setPassword({ ...password, currentPassword: event.target.value })} required /></div>
            <div><Label>New password</Label><Input type="password" minLength={10} autoComplete="new-password" value={password.newPassword} onChange={event => setPassword({ ...password, newPassword: event.target.value })} required /></div>
            <div><Label>Confirm new password</Label><Input type="password" minLength={10} autoComplete="new-password" value={password.confirmPassword} onChange={event => setPassword({ ...password, confirmPassword: event.target.value })} required /></div>
            <div className="flex justify-end"><Button type="submit" disabled={saving}><KeyRound size={14} />Update password</Button></div>
          </form>
        </CardContent></Card>
      </div>
    </div>
  </div>
}
