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
import { useSession } from '../stores/session'

interface Branding { businessName: string; logoKey: string | null; defaultLanguage: Lang; signupEnabled: boolean; firstAccount: boolean }

const NOTICES = ['TOKEN_REUSED', 'ORIGIN_REJECTED', 'SESSION_IDLE', 'SESSION_REPLACED'] as const
function SignIn() {
  const { t } = useTranslation(); const signIn = useSession((s) => s.signIn); const notice = useSession((s) => s.notice)
  const [email, setEmail] = useState(''); const [password, setPassword] = useState(''); const [busy, setBusy] = useState(false); const [error, setError] = useState<ApiError | null>(null)
  const submit = async () => { setBusy(true); setError(null); try { await signIn(email, password) } catch (e) { setError(toApiError(e)); setBusy(false) } }
  return (
    <form onSubmit={(e) => { e.preventDefault(); void submit() }} className="space-y-4">
      {notice && !error && <p role="status" className="rounded-lg bg-warn-soft px-3 py-2.5 text-sm font-medium text-warn">{t(NOTICES.find((n) => n === notice) ? `errors.${notice as (typeof NOTICES)[number]}` : 'errors.SESSION_EXPIRED')}</p>}
      <Field label={t('field.email')}>{(a) => <Input {...a} type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} />}</Field>
      <Field label={t('field.password')}>{(a) => <PasswordInput {...a} autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />}</Field>
      <ErrorNote error={error} /><Button type="submit" busy={busy} className="w-full">{t('auth.signIn')}</Button>
      <p className="text-center text-sm text-muted">{t('auth.oneDevice')}</p>
    </form>
  )
}

/** Nobody chooses a role here. The first account of a new installation runs it; everyone after waits for a superadmin to give a role. */
function SignUp({ first }: { first: boolean }) {
  const { t } = useTranslation(); const signIn = useSession((s) => s.signIn); const [f, setF] = useState({ name: '', email: '', password: '' }); const [busy, setBusy] = useState(false); const [error, setError] = useState<ApiError | null>(null); const [sent, setSent] = useState(false)
  const submit = async () => { setBusy(true); setError(null); try { const r = await send<{ status: 'ACTIVE' | 'PENDING' }>('post', '/auth/register', f); if (r.status === 'ACTIVE') await signIn(f.email, f.password); else setSent(true) } catch (e) { setError(toApiError(e)) } finally { setBusy(false) } }
  if (sent) return <div role="status" className="space-y-4 py-4 text-center"><CheckCircle2 className="mx-auto size-12 text-ok" /><p className="text-lg font-bold">{t('landing.sentTitle')}</p><p className="break-words text-muted">{t('landing.sentText', { email: f.email })}</p><LinkButton to="/login" className="w-full">{t('auth.signIn')}</LinkButton></div>
  return (
    <form onSubmit={(e) => { e.preventDefault(); void submit() }} className="space-y-4">
      <p className="rounded-lg bg-sunken px-3 py-2.5 text-sm">{t(first ? 'landing.firstHelp' : 'landing.roleHelp')}</p>
      <Field label={t('field.name')}>{(a) => <Input {...a} required maxLength={100} autoComplete="name" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />}</Field>
      <Field label={t('field.email')}>{(a) => <Input {...a} type="email" required maxLength={200} autoComplete="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} />}</Field>
      <Field label={t('field.password')} hint={t('auth.passwordRule')}>{(a) => <PasswordInput {...a} required minLength={10} maxLength={128} autoComplete="new-password" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} />}</Field>
      <ErrorNote error={error} /><Button type="submit" busy={busy} className="w-full">{t(first ? 'landing.signUp' : 'landing.send')}</Button>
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
    <div className="brand-glow flex min-h-dvh flex-col text-ivory sm:items-center sm:justify-center sm:p-6">
      <div className="sm:w-full sm:max-w-md"><header className="flex items-center gap-4 px-6 pt-12 pb-8 sm:px-0 sm:pt-0"><img src={brand?.logoKey ? imageUrl(brand.logoKey) : '/logo.svg'} alt="" className="size-14 rounded-2xl object-contain ring-1 ring-white/20" /><h1 className="min-w-0 text-3xl font-bold break-words">{brand?.businessName ?? 'MITWABA'}</h1></header></div>
      <main aria-label={t(signingUp ? 'landing.signUp' : 'auth.signIn')} className="flex-1 rounded-t-3xl bg-bg px-5 pt-5 pb-8 text-ink sm:w-full sm:max-w-md sm:flex-none sm:rounded-2xl sm:px-7 sm:pt-7 sm:shadow-2xl">
        <nav className="mb-6 flex gap-1 rounded-lg bg-sunken p-1">{tab('/login', t('auth.signIn'), !signingUp)}{tab('/signup', t('landing.signUp'), signingUp)}</nav>
        {!brand && problem && <p role="status" className="mb-4 rounded-lg bg-warn-soft px-3 py-2.5 text-sm font-medium text-warn">{q.isFetching ? t('landing.waking') : text(problem)}</p>}
        {!signingUp ? <SignIn /> : brand?.signupEnabled === false && !brand.firstAccount ? <p className="rounded-lg bg-warn-soft p-4 font-medium text-warn">{t('landing.closed')}</p> : <SignUp first={!!brand?.firstAccount} />}
        <div className="mt-6 flex justify-center gap-1 text-sm">{(['fr', 'en'] as const).map((l) => <button key={l} type="button" lang={l} aria-pressed={i18n.language === l} onClick={() => setLang(l)} className={`min-h-9 rounded-md px-3 ${i18n.language === l ? 'font-bold' : 'text-muted'}`}>{l === 'fr' ? 'Français' : 'English'}</button>)}</div>
        <InstallButton className="mt-2 w-full text-sm text-muted" />
      </main>
    </div>
  )
}
