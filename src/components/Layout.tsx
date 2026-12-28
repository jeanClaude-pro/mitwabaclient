import { useQuery } from '@tanstack/react-query'
import { clsx } from 'clsx'
import { ArrowLeftRight, Bell, Boxes, ClipboardCheck, ClipboardList, CloudUpload, FileBarChart, FileClock, FolderTree, Layers, LayoutDashboard, LogOut, Menu, Plus, RefreshCw, Send, Settings, ShieldCheck, Users, WifiOff, type LucideIcon } from 'lucide-react'
import { Fragment, Suspense, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { get, imageUrl } from '../lib/api'
import { useQueue } from '../lib/hooks'
import { setTimezone } from '../lib/format'
import { usePendingSubmissions, useSettings } from '../lib/queries'
import type { Role } from '../lib/types'
import { useCanWrite, useIsManager, useSession } from '../stores/session'
import { useUi } from '../stores/ui'
import { InstallButton } from './InstallButton'
import { OperationDialog } from './OperationDialog'
import { Button, Confirm, Dialog, IconButton, ListSkeleton } from './ui'

const ALL: Role[] = ['SUPERADMIN', 'STOCK_MANAGER', 'VIEWER']; const READERS: Role[] = ['SUPERADMIN', 'VIEWER']; const MANAGER: Role[] = ['STOCK_MANAGER']; const ADMIN: Role[] = ['SUPERADMIN']
type Group = 'main' | 'stock' | 'control' | 'admin'
const NAV = [
  { to: '/', key: 'myOperations', icon: Send, roles: MANAGER, group: 'main' }, { to: '/operations/new', key: 'bulk', icon: Layers, roles: MANAGER, group: 'main' }, { to: '/sync', key: 'sync', icon: CloudUpload, roles: MANAGER, group: 'main' },
  { to: '/', key: 'dashboard', icon: LayoutDashboard, roles: READERS, group: 'main' }, { to: '/submissions', key: 'submissionsShort', icon: Send, roles: ADMIN, group: 'main' },
  { to: '/products', key: 'products', icon: Boxes, roles: READERS, group: 'stock' }, { to: '/movements', key: 'movementsShort', icon: ArrowLeftRight, roles: READERS, group: 'stock' }, { to: '/stocktaking', key: 'stocktaking', icon: ClipboardList, roles: READERS, group: 'stock' }, { to: '/corrections', key: 'corrections', icon: ClipboardCheck, roles: ADMIN, group: 'stock' }, { to: '/catalog', key: 'catalogShort', icon: FolderTree, roles: ADMIN, group: 'stock' },
  { to: '/reports', key: 'reports', icon: FileBarChart, roles: READERS, group: 'control' }, { to: '/audit', key: 'audit', icon: FileClock, roles: ADMIN, group: 'control' }, { to: '/integrity', key: 'integrity', icon: ShieldCheck, roles: ADMIN, group: 'control' },
  { to: '/users', key: 'users', icon: Users, roles: ADMIN, group: 'admin' }, { to: '/settings', key: 'settings', icon: Settings, roles: ALL, group: 'admin' },
] as const satisfies readonly { to: string; key: string; icon: LucideIcon; roles: Role[]; group: Group }[]

function Brand() { const s = useSettings(); return <div className="flex min-w-0 items-center gap-3"><img src={s?.logoKey ? imageUrl(s.logoKey) : '/logo.svg'} alt="" className="size-9 rounded-lg object-contain ring-1 ring-white/15" /><div className="min-w-0 leading-tight"><p className="truncate font-bold tracking-wide">{s?.businessName ?? 'MITWABA'}</p>{s && s.businessName !== 'MITWABA' && <p className="text-xs text-ivory/70">MITWABA</p>}</div></div> }

export function Layout() {
  const { t } = useTranslation(); const nav = useNavigate(); const { pathname } = useLocation(); const user = useSession((s) => s.user); const status = useSession((s) => s.status); const boot = useSession((s) => s.boot); const signOut = useSession((s) => s.signOut)
  const canWrite = useCanWrite(); const manager = useIsManager(); const online = useUi((s) => s.online); const openOperation = useUi((s) => s.openOperation); const [menu, setMenu] = useState(false); const [leaving, setLeaving] = useState(false); const [busy, setBusy] = useState(false)
  const timezone = useSettings()?.timezone; useEffect(() => { if (timezone) setTimezone(timezone) }, [timezone])
  const queue = useQueue(); const pending = queue.filter((q) => q.status === 'PENDING').length; const rejected = queue.filter((q) => q.status === 'REJECTED').length
  const unread = useQuery({ queryKey: ['notifications', 'count'], queryFn: () => get<{ count: number }>('/notifications/unread-count'), refetchInterval: 60_000, enabled: status === 'user' && !manager }).data?.count ?? 0
  const toConfirm = usePendingSubmissions()
  const items = NAV.filter((n) => user && (n.roles as readonly Role[]).includes(user.role)); const offline = !online || status === 'offline'
  const links = (close?: () => void) => items.map((n, i) => <Fragment key={n.to}>{n.group !== 'main' && n.group !== items[i - 1]?.group && (user?.role === 'SUPERADMIN' ? <p className={clsx('px-3 pt-3 pb-1 text-xs font-semibold', close ? 'text-muted' : 'text-ivory/60')}>{t(`nav.group.${n.group}`)}</p> : null)}<NavLink to={n.to} end={n.to === '/'} onClick={close} className={({ isActive }) => clsx('flex items-center gap-3 rounded-lg px-3 font-medium transition-colors', close ? 'min-h-11' : 'min-h-10', close ? (isActive ? 'bg-sunken' : 'hover:bg-sunken') : isActive ? 'bg-white/12 text-white' : 'text-ivory/80 hover:bg-white/8 hover:text-white')}><n.icon aria-hidden className="size-5 shrink-0" /><span className="min-w-0 flex-1 truncate">{t(`nav.${n.key}`)}</span>{n.to === '/submissions' && toConfirm > 0 && <span className="num rounded-full bg-gold px-2 text-xs leading-5 font-bold text-[#1d1608]">{toConfirm}</span>}</NavLink></Fragment>)
  const status_ = <>
    {canWrite && (pending + rejected > 0) && <IconButton label={t('sync.badge', { pending, rejected })} className="hover:bg-white/10" onClick={() => nav('/sync')}><CloudUpload /><Count n={pending + rejected} tone={rejected ? 'danger' : 'gold'} /></IconButton>}
    {!manager && <IconButton label={t('nav.notifications')} className="hover:bg-white/10" onClick={() => nav('/notifications')}><Bell />{unread > 0 && <Count n={unread} tone="gold" />}</IconButton>}
  </>
  const tab = (to: string, label: string, Icon: LucideIcon) => { const on = to === '/' ? pathname === '/' : pathname.startsWith(to); return <NavLink to={to} end={to === '/'} className={clsx('flex flex-1 flex-col items-center justify-center gap-0.5 text-[11px] font-semibold', on ? 'text-ink' : 'text-muted')}><Icon aria-hidden className="size-[22px]" strokeWidth={on ? 2.4 : 1.8} />{label}</NavLink> }
  return (
    <div className="min-h-dvh lg:pl-64">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-lg focus:bg-surface focus:px-4 focus:py-2">{t('common.skip')}</a>
      <aside className="fixed inset-y-0 left-0 hidden w-64 flex-col bg-brand p-4 text-ivory lg:flex">
        <div className="flex items-center justify-between gap-1"><Brand /><div className="-mr-2 flex shrink-0">{status_}</div></div>
        {canWrite && <Button variant="gold" className="mt-5 w-full" onClick={() => openOperation()}><Plus />{t('operation.title')}</Button>}
        <nav aria-label={t('nav.main')} className="mt-3 flex-1 space-y-0.5 overflow-y-auto [scrollbar-color:rgb(255_255_255/0.25)_transparent] [scrollbar-width:thin]">{links()}</nav>
        <InstallButton onDark className="mt-3 w-full justify-start px-3 font-medium" />
        <div className="mt-3 flex items-center gap-2 border-t border-white/15 pt-3"><div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold">{user?.name}</p><p className="text-xs text-ivory/70">{user && t(`role.${user.role}`)}</p></div><IconButton label={t('auth.signOut')} className="hover:bg-white/10" onClick={() => setLeaving(true)}><LogOut /></IconButton></div>
      </aside>
      <header className="sticky top-0 z-20 flex min-h-[calc(3.5rem+env(safe-area-inset-top))] items-center justify-between bg-brand pt-[env(safe-area-inset-top)] pr-1 pl-4 text-ivory lg:hidden"><Brand /><div className="flex">{status_}</div></header>
      {offline && <div role="status" className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 bg-warn-soft px-4 py-2 text-sm font-medium text-warn"><WifiOff aria-hidden className="size-4" />{t('offline.banner')}{status === 'offline' && <button type="button" className="inline-flex items-center gap-1 underline" onClick={() => void boot()}><RefreshCw className="size-3.5" />{t('common.retry')}</button>}</div>}
      <main id="main" className="mx-auto w-full max-w-6xl px-4 pt-5 pb-28 sm:px-6 lg:px-8 lg:pt-7 lg:pb-10"><Suspense fallback={<ListSkeleton />}><Outlet /></Suspense></main>
      <nav aria-label={t('nav.main')} className="fixed inset-x-0 bottom-0 z-20 flex h-[calc(4rem+env(safe-area-inset-bottom))] items-stretch border-t border-line bg-surface pb-[env(safe-area-inset-bottom)] lg:hidden">
        {tab('/', t('nav.home'), manager ? Send : LayoutDashboard)}{manager ? tab('/operations/new', t('nav.bulkShort'), Layers) : tab('/products', t('nav.products'), Boxes)}
        {canWrite && <div className="flex flex-1 items-center justify-center"><button type="button" aria-label={t('operation.title')} onClick={() => openOperation()} className="-mt-7 flex size-15 items-center justify-center rounded-full bg-gold text-[#1d1608] shadow-lg ring-4 ring-bg active:scale-95"><Plus className="size-7" strokeWidth={2.5} /></button></div>}
        {manager ? tab('/sync', t('nav.syncShort'), CloudUpload) : tab('/movements', t('nav.movementsShort'), ArrowLeftRight)}
        <button type="button" onClick={() => setMenu(true)} className="flex flex-1 flex-col items-center justify-center gap-0.5 text-[11px] font-semibold text-muted"><span className="relative"><Menu aria-hidden className="size-[22px]" strokeWidth={1.8} />{toConfirm > 0 && <span className="absolute -top-0.5 -right-1 size-2.5 rounded-full bg-gold ring-2 ring-surface" />}</span>{t('nav.more')}</button>
      </nav>
      {menu && <Dialog title={user?.name ?? ''} onClose={() => setMenu(false)}><nav className="-mx-2 space-y-0.5">{links(() => setMenu(false))}<InstallButton className="w-full justify-start px-3 font-medium [&_svg]:size-5" /><button type="button" onClick={() => { setMenu(false); setLeaving(true) }} className="flex min-h-11 w-full items-center gap-3 rounded-lg px-3 font-medium text-danger hover:bg-sunken"><LogOut className="size-5" />{t('auth.signOut')}</button></nav></Dialog>}
      {leaving && <Confirm title={t('auth.signOut')} message={pending + rejected ? t('auth.signOutPending', { count: pending + rejected }) : t('auth.signOutText')} action={t('auth.signOut')} busy={busy} onClose={() => setLeaving(false)} onConfirm={() => { setBusy(true); void signOut() }} />}
      <OperationDialog />
    </div>
  )
}
const Count = ({ n, tone }: { n: number; tone: 'gold' | 'danger' }) => <span className={clsx('num absolute top-1 right-0.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full px-1 text-[11px] leading-none font-bold', tone === 'gold' ? 'bg-gold text-[#1d1608]' : 'bg-[#a8322a] text-white')}>{n > 99 ? '99+' : n}</span>
