import { Eye, EyeOff } from 'lucide-react'
import { useState, type InputHTMLAttributes } from 'react'
import { useTranslation } from 'react-i18next'
import { send, toApiError, type ApiError } from '../lib/api'
import { Button, ErrorNote, Field, IconButton, Input } from './ui'

export function PasswordInput(p: InputHTMLAttributes<HTMLInputElement>) {
  const { t } = useTranslation(); const [show, setShow] = useState(false)
  return <div className="relative"><Input {...p} type={show ? 'text' : 'password'} className="pr-12" /><IconButton label={show ? t('auth.hide') : t('auth.show')} className="absolute top-0 right-0" onClick={() => setShow(!show)}>{show ? <EyeOff /> : <Eye />}</IconButton></div>
}
export function PasswordForm({ onDone }: { onDone: () => void }) {
  const { t } = useTranslation(); const [f, setF] = useState({ current: '', next: '', again: '' }); const [busy, setBusy] = useState(false); const [error, setError] = useState<ApiError | null>(null); const mismatch = f.again !== '' && f.next !== f.again
  const submit = async () => {
    if (mismatch) return
    setBusy(true); setError(null)
    try { await send('post', '/auth/change-password', { currentPassword: f.current, newPassword: f.next }); setF({ current: '', next: '', again: '' }); onDone() } catch (e) { setError(toApiError(e)) } finally { setBusy(false) }
  }
  return (
    <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); void submit() }}>
      <Field label={t('auth.currentPassword')}>{(a) => <PasswordInput {...a} autoComplete="current-password" required value={f.current} onChange={(e) => setF({ ...f, current: e.target.value })} />}</Field>
      <Field label={t('auth.newPassword')} hint={t('auth.passwordRule')}>{(a) => <PasswordInput {...a} autoComplete="new-password" required minLength={10} value={f.next} onChange={(e) => setF({ ...f, next: e.target.value })} />}</Field>
      <Field label={t('auth.repeatPassword')} error={mismatch ? t('issues.MISMATCH') : undefined}>{(a) => <PasswordInput {...a} autoComplete="new-password" required value={f.again} onChange={(e) => setF({ ...f, again: e.target.value })} />}</Field>
      <ErrorNote error={error} /><Button type="submit" busy={busy} disabled={mismatch}>{t('auth.changePassword')}</Button>
    </form>
  )
}
