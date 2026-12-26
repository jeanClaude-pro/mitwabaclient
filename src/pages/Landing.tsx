import { useQuery } from '@tanstack/react-query'
import { CheckCircle2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useLocation } from 'react-router-dom'
import { InstallButton } from '../components/InstallButton'
import { PasswordInput } from '../components/PasswordForm'
import { Button, ErrorNote, Field, Input, LinkButton } from '../components/ui'
import { applyDefaultLang, setLang, type Lang } from '../i18n'
import { get, imageUrl, send, toApiError, type ApiError } from '../lib/api'
import { useErrorText } from '../lib/errors'
import { ROLES, type Role } from '../lib/types'
import { useSession } from '../stores/session'

interface Branding { businessName: string; logoKey: string | null; defaultLanguage: Lang; signupEnabled: boolean; firstAccount: boolean }

function SignIn() {
  const { t } = useTranslation(); const signIn = useSession((s) => s.signIn); const notice = useSession((s) => s.notice)
  const [email, setEmail] = useState(''); const [password, setPassword] = useState(''); const [busy, setBusy] = useState(false); const [error, setError] = useState<ApiError | null>(null)
  const submit = async () => { setBusy(true); setError(null); try { await signIn(email, password) } catch (e) { setError(toApiError(e)); setBusy(false) } }
  return (
    <form onSubmit={(e) => { e.preventDefault(); void submit() }} className="space-y-4">
      {notice && !error && <p role="status" className="rounded-lg bg-warn-soft px-3 py-2.5 text-sm font-medium text-warn">{t(notice === 'TOKEN_REUSED' || notice === 'ORIGIN_REJECTED' ? `errors.${notice}` : 'errors.SESSION_EXPIRED')}</p>}
      <Field label={t('field.email')}>{(a) => <Input {...a} type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} />}</Field>
      <Field label={t('field.password')}>{(a) => <PasswordInput {...a} autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />}</Field>
      <ErrorNote error={error} /><Button type="submit" busy={busy} className="w-full">{t('auth.signIn')}</Button>
    </form>
  )
}

/** While no account exists, a super-administrator signing up here is let in at once; everyone after waits for approval. */
function SignUp({ first }: { first: boolean }) {
  const { t } = useTranslation(); const signIn = useSession((s) => s.signIn); const [f, setF] = useState({ name: '', email: '', password: '' }); const [role, setRole] = useState<Role | null>(first ? 'SUPERADMIN' : null); const [busy, setBusy] = useState(false); const [error, setError] = useState<ApiError | null>(null); const [sent, setSent] = useState(false)
  const submit = async () => { setBusy(true); setError(null); try { const r = await send<{ status: 'ACTIVE' | 'PENDING' }>('post', '/auth/register', { ...f, role }); if (r.status === 'ACTIVE') await signIn(f.email, f.password); else setSent(true) } catch (e) { setError(toApiError(e)) } finally { setBusy(false) } }
  if (sent) return <div role="status" className="space-y-4 py-4 text-center"><CheckCircle2 className="mx-auto size-12 text-ok" /><p className="text-lg font-bold">{t('landing.sentTitle')}</p><p className="break-words text-muted">{t('landing.sentText', { email: f.email })}</p><LinkButton to="/login" className="w-full">{t('auth.signIn')}</LinkButton></div>
  return (
    <form onSubmit={(e) => { e.preventDefault(); void submit() }} className="space-y-4">
      <fieldset><legend className="mb-1 text-sm font-semibold">{t('landing.chooseRole')}</legend>
        <div className="divide-y divide-line overflow-hidden rounded-lg border border-line bg-surface">{ROLES.map((r) => <label key={r} className="flex cursor-pointer items-start gap-3 p-3 has-checked:bg-ok-soft has-focus-visible:outline-2 has-focus-visible:-outline-offset-2 has-focus-visible:outline-gold"><input type="radio" name="role" required value={r} checked={role === r} onChange={() => setRole(r)} className="mt-1 size-[18px] shrink-0 accent-[var(--primary)]" /><span><span className="block leading-snug font-semibold">{t(`role.${r}`)}</span><span className="block text-sm text-muted">{t(`roleText.${r}`)}</span></span></label>)}</div>
        <p className="mt-1 text-sm text-muted">{t(!first ? 'landing.roleHelp' : role === 'SUPERADMIN' ? 'landing.firstHelp' : 'landing.firstOther')}</p></fieldset>
      <Field label={t('field.name')}>{(a) => <Input {...a} required maxLength={100} autoComplete="name" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />}</Field>
      <Field label={t('field.email')}>{(a) => <Input {...a} type="email" required maxLength={200} autoComplete="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} />}</Field>
      <Field label={t('field.password')} hint={t('auth.passwordRule')}>{(a) => <PasswordInput {...a} required minLength={10} maxLength={128} autoComplete="new-password" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} />}</Field>
      <ErrorNote error={error} /><Button type="submit" busy={busy} className="w-full">{t(first && role === 'SUPERADMIN' ? 'landing.signUp' : 'landing.send')}</Button>
    </form>
  )
}

export function Landing() {
  const { t, i18n } = useTranslation(); const text = useErrorText(); const signingUp = useLocation().pathname === '/signup'
  // The hosting plan lets the server sleep: keep trying while it wakes instead of leaving the visitor with an error.
  const q = useQuery({ queryKey: ['branding'], queryFn: () => get<Branding>('/settings/public'), retry: (n, e) => toApiError(e).isNetwork && n < 12, retryDelay: 5000 }); const brand = q.data; const problem = q.failureReason ? toApiError(q.failureReason) : null
  useEffect(() => { if (brand) applyDefaultLang(brand.defaultLanguage) }, [brand])
  const tab = (to: string, label: string, on: boolean) => <Link to={to} replace aria-current={on ? 'page' : undefined} className={`flex min-h-10 flex-1 items-center justify-center rounded-md px-3 text-center font-semibold ${on ? 'bg-surface shadow-sm' : 'text-muted hover:text-ink'}`}>{label}</Link>
  return (
    <div className="flex min-h-dvh flex-col bg-brand text-ivory sm:items-center sm:justify-center sm:p-6">
      <header className="flex items-center gap-4 px-6 pt-12 pb-8 sm:w-full sm:max-w-md sm:px-0 sm:pt-0"><img src={brand?.logoKey ? imageUrl(brand.logoKey) : '/logo.svg'} alt="" className="size-14 rounded-2xl object-contain ring-1 ring-white/20" /><h1 className="min-w-0 text-3xl font-bold break-words">{brand?.businessName ?? 'MITWABA'}</h1></header>
      <main aria-label={t(signingUp ? 'landing.signUp' : 'auth.signIn')} className="flex-1 rounded-t-3xl bg-bg px-5 pt-5 pb-8 text-ink sm:w-full sm:max-w-md sm:flex-none sm:rounded-2xl sm:px-7 sm:pt-7">
        <nav className="mb-6 flex gap-1 rounded-lg bg-sunken p-1">{tab('/login', t('auth.signIn'), !signingUp)}{tab('/signup', t('landing.signUp'), signingUp)}</nav>
        {!brand && problem && <p role="status" className="mb-4 rounded-lg bg-warn-soft px-3 py-2.5 text-sm font-medium text-warn">{q.isFetching ? t('landing.waking') : text(problem)}</p>}
        {!signingUp ? <SignIn /> : brand?.signupEnabled === false && !brand.firstAccount ? <p className="rounded-lg bg-warn-soft p-4 font-medium text-warn">{t('landing.closed')}</p> : <SignUp key={String(brand?.firstAccount)} first={!!brand?.firstAccount} />}
        <div className="mt-6 flex justify-center gap-1 text-sm">{(['fr', 'en'] as const).map((l) => <button key={l} type="button" lang={l} aria-pressed={i18n.language === l} onClick={() => setLang(l)} className={`min-h-9 rounded-md px-3 ${i18n.language === l ? 'font-bold' : 'text-muted'}`}>{l === 'fr' ? 'Français' : 'English'}</button>)}</div>
        <InstallButton className="mt-2 w-full text-sm text-muted" />
      </main>
    </div>
  )
}
