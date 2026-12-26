import { useQuery, useQueryClient } from '@tanstack/react-query'
import { ImagePlus, Smartphone } from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { PasswordForm } from '../components/PasswordForm'
import { Badge, Button, Checkbox, ErrorNote, Field, Input, ListSkeleton, PageHeader, Segmented, Select } from '../components/ui'
import { setLang, type Lang } from '../i18n'
import { get, imageUrl, send, toApiError, upload, type ApiError } from '../lib/api'
import { useErrorText } from '../lib/errors'
import { fmtDateTime, parseCount, unitName } from '../lib/format'
import { shrinkImage } from '../lib/image'
import { disablePush, enablePush, pushActive, pushSupported } from '../lib/push'
import { useAction, useSettings } from '../lib/queries'
import { BASE_UNITS, type BaseUnit, type DeviceSession, type Settings } from '../lib/types'
import { useIsAdmin } from '../stores/session'
import { useUi, type Theme } from '../stores/ui'

const Section = ({ title, children }: { title: string; children: ReactNode }) => <section className="panel space-y-4 p-5"><h2 className="text-lg font-bold">{title}</h2>{children}</section>
function Install() {
  const { t } = useTranslation(); const prompt = useUi((s) => s.installPrompt)
  return <Section title={t('pwa.install')}>{matchMedia('(display-mode: standalone)').matches ? <p className="text-muted">{t('pwa.installed')}</p> : prompt ? <Button onClick={() => void prompt.prompt()}><Smartphone />{t('pwa.installAction')}</Button> : <ul className="list-disc space-y-1 pl-5 text-muted"><li>{t('pwa.android')}</li><li>{t('pwa.iphone')}</li></ul>}</Section>
}
function Preferences({ settings }: { settings: Settings }) {
  const { t, i18n } = useTranslation(); const theme = useUi((s) => s.theme); const setTheme = useUi((s) => s.setTheme); const text = useErrorText(); const [push, setPush] = useState<boolean | null>(null); const key = settings.pushPublicKey
  useEffect(() => { let live = true; void pushActive().then((v) => { if (live) setPush(v) }); return () => { live = false } }, [])
  const toggle = async () => { try { if (push) { await disablePush(); setPush(false) } else if (key) { if ((await enablePush(key)) === 'denied') toast.error(t('settings.pushDenied')); else setPush(true) } } catch (e) { toast.error(text(toApiError(e))) } }
  return <Section title={t('settings.device')}><div className="flex flex-wrap gap-6"><div><p className="mb-1 text-sm font-semibold">{t('settings.language')}</p><Segmented<Lang> label={t('settings.language')} value={i18n.language === 'en' ? 'en' : 'fr'} onChange={setLang} options={[{ value: 'fr', label: 'Français' }, { value: 'en', label: 'English' }]} /></div><div><p className="mb-1 text-sm font-semibold">{t('settings.theme')}</p><Segmented<Theme> label={t('settings.theme')} value={theme} onChange={setTheme} options={(['light', 'dark', 'system'] as const).map((v) => ({ value: v, label: t(`settings.themes.${v}`) }))} /></div></div>{key && pushSupported() && push !== null && <Checkbox label={t('settings.push')} hint={t('settings.pushHint')} checked={push} onChange={() => void toggle()} />}</Section>
}
function device(ua: string) { const os = /Android|iPhone|iPad|Windows|Mac OS|Linux/.exec(ua)?.[0] ?? ''; const br = /Edg|OPR|Firefox|Chrome|Safari/.exec(ua)?.[0] ?? ''; return [os === 'Mac OS' ? 'Mac' : os, br === 'Edg' ? 'Edge' : br === 'OPR' ? 'Opera' : br].filter(Boolean).join(' · ') || '?' }
function Sessions() {
  const { t } = useTranslation(); const q = useQuery<DeviceSession[], ApiError>({ queryKey: ['sessions'], queryFn: () => get('/auth/sessions') }); const revoke = useAction((id: string) => send('delete', `/auth/sessions/${id}`), ['sessions'])
  return <Section title={t('settings.sessions')}><ErrorNote error={q.error ?? revoke.error} /><ul className="divide-y divide-line">{q.data?.map((s) => <li key={s._id} className="flex items-center justify-between gap-3 py-2"><div><p className="font-medium">{device(s.userAgent)} {s.current && <Badge tone="ok">{t('settings.thisDevice')}</Badge>}</p><p className="text-sm text-muted">{t('settings.lastSeen', { date: fmtDateTime(s.rotatedAt) })}</p></div>{!s.current && <Button variant="secondary" busy={revoke.isPending && revoke.variables === s._id} onClick={() => revoke.mutate(s._id)}>{t('settings.revoke')}</Button>}</li>)}</ul></Section>
}
function Business({ settings }: { settings: Settings }) {
  const { t } = useTranslation(); const qc = useQueryClient(); const [f, setF] = useState(settings); const [minText, setMin] = useState(String(settings.defaultMinStock)); const [daysText, setDays] = useState(String(settings.notifications.retentionDays)); const [logoError, setLogoError] = useState<ApiError | null>(null); const min = parseCount(minText); const days = parseCount(daysText); const daysOk = days >= 7 && days <= 730
  const { businessName, address, phone, email, defaultLanguage, timezone, defaultUnit, signupEnabled, financeEnabled, currencies, reportFooter, notifications } = f
  const save = useAction(() => send<Settings>('patch', '/settings', { businessName, address, phone, email, defaultLanguage, timezone, defaultUnit, defaultMinStock: min, signupEnabled, financeEnabled, currencies, reportFooter, notifications: { lowStock: notifications.lowStock, outOfStock: notifications.outOfStock, push: notifications.push, retentionDays: days } }), ['settings', 'products', 'dashboard', 'report'], () => toast.success(t('common.saved')))
  const input = (k: 'businessName' | 'address' | 'phone' | 'email' | 'reportFooter', type = 'text') => <Field label={t(`settings.${k}`)} optional={k !== 'businessName'}>{(a) => <Input {...a} type={type} required={k === 'businessName'} maxLength={k === 'address' ? 300 : k === 'phone' ? 60 : k === 'businessName' ? 100 : 200} value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} />}</Field>
  const note = (k: 'lowStock' | 'outOfStock' | 'push', label: string) => <Checkbox label={label} checked={notifications[k]} onChange={(e) => setF({ ...f, notifications: { ...notifications, [k]: e.target.checked } })} />
  const logo = async (file: File | undefined) => { if (!file) return; setLogoError(null); try { await upload('put', '/settings/logo', await shrinkImage(file, 400, 'image/png')); await qc.invalidateQueries({ queryKey: ['settings'] }) } catch (e) { setLogoError(toApiError(e)) } }
  const zones = [...new Set([settings.timezone, ...Intl.supportedValuesOf('timeZone').filter((z) => /^(Africa|Europe)\//.test(z))])].sort()
  return (
    <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); save.mutate(undefined) }}>
      <Section title={t('settings.business')}><div className="flex items-center gap-4"><img src={settings.logoKey ? imageUrl(settings.logoKey) : '/logo.svg'} alt="" className="size-16 rounded-xl border border-line object-contain" /><label className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border border-line px-4 font-semibold focus-within:outline-2 focus-within:outline-gold hover:bg-sunken"><ImagePlus className="size-[18px]" />{t('settings.logo')}<input type="file" accept="image/*" className="sr-only" onChange={(e) => void logo(e.target.files?.[0])} /></label></div><ErrorNote error={logoError} />{input('businessName')}<div className="grid gap-4 sm:grid-cols-2">{input('phone', 'tel')}{input('email', 'email')}</div>{input('address')}{input('reportFooter')}</Section>
      <Section title={t('settings.stock')}><div className="grid gap-4 sm:grid-cols-2">
        <Field label={t('settings.defaultUnit')}>{(a) => <Select {...a} value={defaultUnit} onChange={(e) => setF({ ...f, defaultUnit: e.target.value as BaseUnit })}>{BASE_UNITS.map((u) => <option key={u} value={u}>{unitName(u)}</option>)}</Select>}</Field><Field label={t('settings.defaultMinStock')} error={Number.isNaN(min) ? t('issues.INVALID_NUMBER') : undefined}>{(a) => <Input {...a} inputMode="numeric" value={minText} onChange={(e) => setMin(e.target.value)} />}</Field>
        <Field label={t('settings.defaultLanguage')}>{(a) => <Select {...a} value={defaultLanguage} onChange={(e) => setF({ ...f, defaultLanguage: e.target.value as Lang })}><option value="fr">Français</option><option value="en">English</option></Select>}</Field><Field label={t('settings.timezone')} hint={t('settings.timezoneHint')}>{(a) => <Select {...a} value={timezone} onChange={(e) => setF({ ...f, timezone: e.target.value })}>{zones.map((z) => <option key={z}>{z}</option>)}</Select>}</Field></div></Section>
      <Section title={t('settings.signup')}><Checkbox label={t('settings.signupEnabled')} hint={t('settings.signupHint')} checked={signupEnabled ?? true} onChange={(e) => setF({ ...f, signupEnabled: e.target.checked })} /></Section>
      <Section title={t('settings.finance')}><Checkbox label={t('settings.financeEnabled')} hint={t('settings.financeHint')} checked={financeEnabled} onChange={(e) => setF({ ...f, financeEnabled: e.target.checked })} />{financeEnabled && <div className="flex gap-6">{(['CDF', 'USD'] as const).map((c) => <Checkbox key={c} label={c} checked={currencies.includes(c)} disabled={currencies.length === 1 && currencies.includes(c)} onChange={(e) => setF({ ...f, currencies: e.target.checked ? [...currencies, c] : currencies.filter((x) => x !== c) })} />)}</div>}</Section>
      <Section title={t('nav.notifications')}><div>{note('lowStock', t('settings.lowStock'))}{note('outOfStock', t('settings.outOfStock'))}{note('push', t('settings.pushAll'))}</div><Field label={t('settings.retention')} hint={t('settings.retentionHint')} error={daysOk ? undefined : t('issues.INVALID_VALUE')}>{(a) => <Input {...a} inputMode="numeric" value={daysText} onChange={(e) => setDays(e.target.value)} className="sm:max-w-40" />}</Field></Section>
      <ErrorNote error={save.error} /><div className="flex justify-end"><Button type="submit" busy={save.isPending} disabled={Number.isNaN(min) || !daysOk}>{t('common.save')}</Button></div>
    </form>
  )
}
export default function SettingsPage() {
  const { t } = useTranslation(); const settings = useSettings(); const admin = useIsAdmin()
  if (!settings) return <><PageHeader title={t('nav.settings')} /><ListSkeleton rows={3} /></>
  return <><PageHeader title={t('nav.settings')} /><div className="max-w-3xl space-y-4"><Preferences settings={settings} />{admin && <Business settings={settings} />}<Section title={t('auth.changePassword')}><PasswordForm onDone={() => toast.success(t('auth.passwordChanged'))} /></Section><Sessions /><Install /></div></>
}
