import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { clsx } from 'clsx'
import { AlertOctagon, AlertTriangle, CheckCheck, ClipboardCheck, Send, ShieldAlert, UserPlus } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router-dom'
import { Button, Empty, ErrorState, ListSkeleton, PageHeader, Pagination, Segmented } from '../components/ui'
import { getPage, send, type ApiError } from '../lib/api'
import { fmtDateTime, fmtNumber, fmtQty } from '../lib/format'
import { useFilters } from '../lib/hooks'
import { useAction } from '../lib/queries'
import type { Alert, PageMeta } from '../lib/types'

const ICON = { LOW_STOCK: AlertTriangle, OUT_OF_STOCK: AlertOctagon, SUBMISSION_PENDING: Send, CORRECTION_PENDING: ClipboardCheck, STOCKTAKING_PENDING: ClipboardCheck, INTEGRITY: ShieldAlert, USER_PENDING: UserPlus } as const
const target = (a: Alert) => (a.product ? `/products/${a.product}` : a.type === 'USER_PENDING' ? '/users' : a.type === 'SUBMISSION_PENDING' ? '/submissions' : a.type === 'CORRECTION_PENDING' ? '/corrections' : a.type === 'STOCKTAKING_PENDING' ? `/stocktaking/${a.resourceId}` : '/integrity')
export default function Notifications() {
  const { t } = useTranslation(); const nav = useNavigate(); const f = useFilters(); const status = f.get('status') === 'RESOLVED' ? 'RESOLVED' : 'ACTIVE'
  const q = useQuery<{ items: Alert[]; meta: PageMeta }, ApiError>({ queryKey: ['notifications', 'list', status, f.page], queryFn: ({ signal }) => getPage('/notifications', { status, page: f.page }, signal), placeholderData: keepPreviousData }); const read = useAction((id: string) => send('post', `/notifications/${id}/read`), ['notifications']); const readAll = useAction(() => send('post', '/notifications/read-all'), ['notifications'])
  const text = (a: Alert) => (a.type === 'LOW_STOCK' ? t('alert.LOW_STOCK', { stock: fmtQty(a.data.stock ?? 0, a.data.baseUnit ?? 'PIECE'), min: fmtNumber(a.data.minStock ?? 0) }) : a.type === 'USER_PENDING' ? t('alert.USER_PENDING', { email: a.data.requestedBy ?? '' }) : t(`alert.${a.type}`, { name: a.data.requestedBy ?? '' }))
  return (
    <>
      <PageHeader title={t('nav.notifications')}><Button variant="secondary" busy={readAll.isPending} onClick={() => readAll.mutate(undefined)}><CheckCheck />{t('notifications.readAll')}</Button></PageHeader><div className="mb-4"><Segmented label={t('field.status')} value={status} onChange={(s) => f.set({ status: s })} options={[{ value: 'ACTIVE', label: t('notifications.active') }, { value: 'RESOLVED', label: t('notifications.resolved') }]} /></div>
      {q.isPending ? <ListSkeleton /> : q.isError ? <ErrorState error={q.error} onRetry={() => void q.refetch()} /> : q.data.items.length === 0 ? <Empty title={t('notifications.empty')} /> : <><ul className="panel divide-y divide-line">{q.data.items.map((a) => { const I = ICON[a.type]; return <li key={a._id}><button type="button" onClick={() => { if (!a.read) read.mutate(a._id); nav(target(a)) }} className="flex w-full items-start gap-3 p-4 text-left hover:bg-sunken"><I aria-hidden className={clsx('mt-0.5 size-5 shrink-0', a.status === 'RESOLVED' ? 'text-muted' : a.severity === 'critical' ? 'text-danger' : a.severity === 'warning' && 'text-warn')} /><span className="min-w-0 flex-1"><span className={clsx('block break-words', !a.read && 'font-bold')}>{a.data.productName ?? a.data.label ?? t('nav.integrity')}</span><span className="block text-sm text-muted">{text(a)}</span><span className="block text-[13px] text-muted">{fmtDateTime(a.lastTriggeredAt)}</span></span>{!a.read && <span className="mt-2 size-2.5 shrink-0 rounded-full bg-gold"><span className="sr-only">{t('notifications.unread')}</span></span>}</button></li> })}</ul><Pagination meta={q.data.meta} onPage={(page) => f.set({ page })} /></>}
    </>
  )
}
