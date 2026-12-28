import { useQueryClient } from '@tanstack/react-query'
import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { toast, Toaster } from 'sonner'
import { useRegisterSW } from 'virtual:pwa-register/react'
import { cacheProducts, syncQueue } from '../lib/offline'
import { refreshStock } from '../lib/queries'
import { useSession } from '../stores/session'
import { useUi } from '../stores/ui'
import { IdleGuard } from './IdleGuard'

/** Background work of the shell: reconnect, send pending operations, refresh the offline copy, offer updates. */
export function AppServices() {
  const { t } = useTranslation(); const qc = useQueryClient(); const online = useUi((s) => s.online); const theme = useUi((s) => s.theme); const status = useSession((s) => s.status); const user = useSession((s) => s.user); const boot = useSession((s) => s.boot)
  const { needRefresh: [needRefresh, setNeedRefresh], updateServiceWorker } = useRegisterSW({ onRegisteredSW: (_url, r) => {
    // Installed apps can stay open for days: look for a new version every hour and each time the app comes back to the front.
    const check = () => { if (r && !r.installing && navigator.onLine) void r.update().catch(() => undefined) }
    setInterval(check, 3_600_000); document.addEventListener('visibilitychange', () => { if (!document.hidden) check() })
  } })
  useEffect(() => { void boot() }, [boot])
  useEffect(() => { if (!online || status !== 'offline') return; void boot(); const id = setInterval(() => void boot(), 20_000); return () => clearInterval(id) }, [online, status, boot])
  const userId = user && !user.mustChangePassword && status === 'user' && online ? user.id : null; const role = user?.role
  useEffect(() => {
    if (!userId || !role) return
    const sync = () => { if (role !== 'VIEWER') syncQueue(userId, role).then((n) => { if (n) { toast.success(t(role === 'STOCK_MANAGER' ? 'sync.sent' : 'sync.confirmed', { count: n })); void refreshStock(qc) } }).catch(() => undefined) }
    const cache = () => { cacheProducts(userId, role).catch(() => undefined) }
    sync(); cache(); const a = setInterval(sync, 30_000); const b = setInterval(cache, 300_000)
    return () => { clearInterval(a); clearInterval(b) }
  }, [userId, role, qc, t])
  useEffect(() => {
    if (!needRefresh) return
    // Nothing can be in progress while the app is opening or nobody is signed in: update now, so no device keeps an old build for good.
    if (performance.now() < 10_000 || (useSession.getState().status === 'guest' && ![...document.querySelectorAll('input')].some((i) => i.type !== 'radio' && i.value))) { void updateServiceWorker(true); return }
    toast(t('pwa.update'), { id: 'update', duration: Infinity, action: { label: t('pwa.reload'), onClick: () => void updateServiceWorker(true) }, onDismiss: () => setNeedRefresh(false) })
  }, [needRefresh, setNeedRefresh, updateServiceWorker, t])
  return <><IdleGuard /><Toaster theme={theme} position="top-center" richColors closeButton /></>
}
