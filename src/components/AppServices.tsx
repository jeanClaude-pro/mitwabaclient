import { useQueryClient } from '@tanstack/react-query'
import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { toast, Toaster } from 'sonner'
import { useRegisterSW } from 'virtual:pwa-register/react'
import { cacheProducts, syncQueue } from '../lib/offline'
import { refreshStock } from '../lib/queries'
import { useSession } from '../stores/session'
import { useUi } from '../stores/ui'

/** Background work of the shell: reconnect, send pending operations, refresh the offline copy, offer updates. */
export function AppServices() {
  const { t } = useTranslation(); const qc = useQueryClient(); const online = useUi((s) => s.online); const theme = useUi((s) => s.theme); const status = useSession((s) => s.status); const user = useSession((s) => s.user); const boot = useSession((s) => s.boot)
  const { needRefresh: [needRefresh, setNeedRefresh], updateServiceWorker } = useRegisterSW()
  useEffect(() => { void boot() }, [boot])
  useEffect(() => { if (!online || status !== 'offline') return; void boot(); const id = setInterval(() => void boot(), 20_000); return () => clearInterval(id) }, [online, status, boot])
  const userId = user && !user.mustChangePassword && status === 'user' && online ? user.id : null; const canWrite = user?.role !== 'VIEWER'
  useEffect(() => {
    if (!userId) return
    const sync = () => { if (canWrite) syncQueue(userId).then((n) => { if (n) { toast.success(t('sync.confirmed', { count: n })); void refreshStock(qc) } }).catch(() => undefined) }
    const cache = () => { cacheProducts(userId).catch(() => undefined) }
    sync(); cache(); const a = setInterval(sync, 30_000); const b = setInterval(cache, 300_000)
    return () => { clearInterval(a); clearInterval(b) }
  }, [userId, canWrite, qc, t])
  useEffect(() => { if (needRefresh) toast(t('pwa.update'), { id: 'update', duration: Infinity, action: { label: t('pwa.reload'), onClick: () => void updateServiceWorker(true) }, onDismiss: () => setNeedRefresh(false) }) }, [needRefresh, setNeedRefresh, updateServiceWorker, t])
  return <Toaster theme={theme} position="top-center" richColors closeButton />
}
