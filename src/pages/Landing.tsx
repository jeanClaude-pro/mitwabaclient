import { useQuery } from '@tanstack/react-query'
import { Boxes, CheckCircle2, CloudOff, FileText } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useLocation } from 'react-router-dom'
import { PasswordInput } from '../components/PasswordForm'
import { Button, ErrorNote, Field, Input, LinkButton } from '../components/ui'
import { applyDefaultLang, setLang, type Lang } from '../i18n'
import { get, imageUrl, send, toApiError, type ApiError } from '../lib/api'
import { fmtNumber, fmtSigned, movementName } from '../lib/format'
import { ROLES, type MovementType, type Role } from '../lib/types'
import { useSession } from '../stores/session'

interface Branding { businessName: string; logoKey: string | null; defaultLanguage: Lang; signupEnabled: boolean; firstAccount: boolean }

function SignIn() {
  const { t } = useTranslation(); const signIn = useSession((s) => s.signIn); const notice = useSession((s) => s.notice)
  const [email, setEmail] = useState(''); const [password, setPassword] = useState(''); const [busy, setBusy] = useState(false); const [error, setError] = useState<ApiError | null>(null)
  const submit = async () => { setBusy(true); setError(null); try { await signIn(email, password) } catch (e) { setError(toApiError(e)); setBusy(false) } }
  return (
    <form onSubmit={(e) => { e.preventDefault(); void submit() }} className="space-y-4">
      {notice && !error && <p role="status" className="rounded-lg bg-warn-soft px-3 py-2.5 text-sm font-medium text-warn">{t(notice === 'TOKEN_REUSED' ? 'errors.TOKEN_REUSED' : 'errors.SESSION_EXPIRED')}</p>}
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

const DAY: [MovementType, number][] = [['INITIAL_STOCK', 100], ['SALE', -20], ['PURCHASE_RECEIPT', 50], ['DAMAGE', -5]]
/** Shows the product's one idea, a ledger that adds itself up, with clearly labelled sample figures. */
function SampleLedger() {
  const { t } = useTranslation()
  return (
    <figure className="max-w-md"><figcaption className="mb-2 text-sm text-ivory/75">{t('landing.example')}</figcaption>
      <table className="num w-full"><thead className="sr-only"><tr><th>{t('field.type')}</th><th>{t('field.quantity')}</th><th>{t('field.balance')}</th></tr></thead>
        <tbody>{DAY.map(([type, n], i) => <tr key={type} className="border-t border-white/15"><td className="py-2">{movementName(type)}</td><td className="py-2 text-right text-ivory/80">{fmtSigned(n)}</td><td className={`w-20 py-2 text-right font-bold ${i === DAY.length - 1 ? 'text-2xl text-[#e3bd78]' : ''}`}>{fmtNumber(DAY.slice(0, i + 1).reduce((a, [, x]) => a + x, 0))}</td></tr>)}</tbody></table></figure>
  )
}

export function Landing() {
  const { t, i18n } = useTranslation(); const signingUp = useLocation().pathname === '/signup'
  const brand = useQuery({ queryKey: ['branding'], queryFn: () => get<Branding>('/settings/public'), retry: false }).data
  useEffect(() => { if (brand) applyDefaultLang(brand.defaultLanguage) }, [brand])
  const tab = (to: string, label: string, on: boolean) => <Link to={to} replace aria-current={on ? 'page' : undefined} className={`flex min-h-10 flex-1 items-center justify-center rounded-md px-3 text-center font-semibold ${on ? 'bg-surface shadow-sm' : 'text-muted hover:text-ink'}`}>{label}</Link>
  return (
    <div className="flex min-h-dvh flex-col bg-brand text-ivory lg:grid lg:grid-cols-[1.15fr_1fr]">
      <header className="flex items-center justify-between gap-3 px-6 pt-6 lg:absolute lg:top-0 lg:left-0 lg:px-14 lg:pt-10"><div className="flex min-w-0 items-center gap-3"><img src={brand?.logoKey ? imageUrl(brand.logoKey) : '/logo.svg'} alt="" className="size-11 rounded-xl object-contain ring-1 ring-white/20" /><p className="truncate text-xl font-bold">{brand?.businessName ?? 'MITWABA'}</p></div></header>
      <main className="contents">
        <section className="px-6 pt-8 pb-7 lg:flex lg:flex-col lg:justify-center lg:gap-10 lg:px-14 lg:py-32">
          <div><h1 className="max-w-lg text-3xl leading-tight font-bold lg:text-5xl">{t('landing.title')}</h1><p className="mt-3 max-w-lg text-ivory/80 lg:mt-5 lg:text-lg">{t('landing.text')}</p></div>
          <div className="hidden space-y-10 lg:block"><SampleLedger /><ul className="space-y-2.5 text-ivory/90">{([[CloudOff, 'offline'], [Boxes, 'packages'], [FileText, 'reports']] as const).map(([I, k]) => <li key={k} className="flex items-center gap-3"><I aria-hidden className="size-5 text-gold" />{t(`landing.${k}`)}</li>)}</ul></div>
        </section>
        <section aria-label={t(signingUp ? 'landing.signUp' : 'auth.signIn')} className="flex flex-1 flex-col rounded-t-3xl bg-bg px-5 pt-5 pb-10 text-ink sm:px-10 lg:min-h-dvh lg:justify-center lg:rounded-none lg:px-14 lg:py-12">
          <div className="mx-auto w-full max-w-md">
            <nav className="mb-6 flex gap-1 rounded-lg bg-sunken p-1">{tab('/login', t('auth.signIn'), !signingUp)}{tab('/signup', t('landing.signUp'), signingUp)}</nav>
            {!signingUp ? <SignIn /> : brand?.signupEnabled === false && !brand.firstAccount ? <p className="rounded-lg bg-warn-soft p-4 font-medium text-warn">{t('landing.closed')}</p> : <SignUp key={String(brand?.firstAccount)} first={!!brand?.firstAccount} />}
            <div className="mt-6 flex justify-center gap-1 text-sm">{(['fr', 'en'] as const).map((l) => <button key={l} type="button" lang={l} aria-pressed={i18n.language === l} onClick={() => setLang(l)} className={`min-h-9 rounded-md px-3 ${i18n.language === l ? 'font-bold' : 'text-muted'}`}>{l === 'fr' ? 'Français' : 'English'}</button>)}</div>
          </div>
        </section>
      </main>
    </div>
  )
}
