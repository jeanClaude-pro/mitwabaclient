import { useQueryClient } from '@tanstack/react-query'
import { CloudUpload, RefreshCw, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Badge, Button, Confirm, Empty, PageHeader } from '../components/ui'
import { ApiError } from '../lib/api'
import type { QueuedOperation } from '../lib/db'
import { useErrorText } from '../lib/errors'
import { fmtDateTime, movementName } from '../lib/format'
import { useQueue } from '../lib/hooks'
import { discardOperation, retryOperation, syncQueue } from '../lib/offline'
import { refreshStock } from '../lib/queries'
import type { Role } from '../lib/types'
import { useSession } from '../stores/session'

const TONE = { REJECTED: 'danger', PENDING: 'warn', CONFIRMED: 'ok' } as const
export default function SyncCenter() {
  const { t } = useTranslation(); const qc = useQueryClient(); const queue = useQueue(); const user = useSession((s) => s.user); const status = useSession((s) => s.status); const boot = useSession((s) => s.boot); const text = useErrorText(); const [busy, setBusy] = useState(false); const [discard, setDiscard] = useState<QueuedOperation | null>(null)
  const run = async (fn: (id: string, role: Role) => Promise<number>) => { if (!user) return; setBusy(true); try { if (status === 'offline') await boot(); if (await fn(user.id, user.role)) await refreshStock(qc) } finally { setBusy(false) } }
  const groups = (['REJECTED', 'PENDING', 'CONFIRMED'] as const).map((s) => [s, queue.filter((q) => q.status === s)] as const).filter(([, l]) => l.length)
  return (
    <>
      <PageHeader title={t('sync.title')} subtitle={t('sync.intro')}><Button busy={busy} disabled={!queue.some((q) => q.status === 'PENDING')} onClick={() => void run(syncQueue)}><RefreshCw />{t('sync.now')}</Button></PageHeader>
      {groups.length === 0 ? <Empty title={t('sync.empty')} icon={<CloudUpload />}>{t('sync.emptyText')}</Empty> : <div className="space-y-6">{groups.map(([s, list]) => <section key={s}><h2 className="mb-2 font-bold">{t(s === 'CONFIRMED' && user?.role === 'STOCK_MANAGER' ? 'sync.sentStatus' : `sync.status.${s}`)} <Badge tone={TONE[s]}>{list.length}</Badge></h2>{s === 'REJECTED' && <p className="mb-2 text-sm text-muted">{t('sync.rejectedText')}</p>}<ul className="panel divide-y divide-line">{list.map((o) => <li key={o.key} className="flex flex-wrap items-start justify-between gap-3 p-4"><div className="min-w-0 flex-1 basis-60"><p className="font-semibold">{movementName(o.body.type)} · {o.label}</p><p className="text-sm text-muted">{fmtDateTime(new Date(o.createdAt))}{o.result && ` · ${o.result.reference}`}</p>{o.errorCode && s === 'REJECTED' && <p className="mt-1 text-sm font-medium text-danger">{text(new ApiError(o.errorCode, 409, o.errorDetails))}</p>}</div>{s === 'REJECTED' && <div className="flex gap-2"><Button variant="secondary" disabled={busy} onClick={() => void run((id, role) => retryOperation(id, role, o))}><RefreshCw />{t('common.retry')}</Button><Button variant="ghost" className="text-danger" onClick={() => setDiscard(o)}><Trash2 />{t('sync.discard')}</Button></div>}</li>)}</ul></section>)}</div>}
      {discard && user && <Confirm danger title={t('sync.discard')} message={t('sync.discardText')} action={t('sync.discard')} onClose={() => setDiscard(null)} onConfirm={() => { void discardOperation(user.id, discard.key); setDiscard(null) }} />}
    </>
  )
}
