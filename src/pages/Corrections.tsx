import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { Badge, Button, Confirm, Empty, ErrorState, Field, Input, ListSkeleton, PageHeader, Pagination, Segmented } from '../components/ui'
import { getPage, newKey, type ApiError } from '../lib/api'
import { fmtDateTime, fmtQty, fmtSigned, unitName } from '../lib/format'
import { useFilters } from '../lib/hooks'
import { useIdempotent } from '../lib/queries'
import type { Correction, PageMeta } from '../lib/types'
import { useIsAdmin } from '../stores/session'

const STATUSES = ['PENDING', 'APPROVED', 'REJECTED'] as const
function Decide({ c, approve, onClose }: { c: Correction; approve: boolean; onClose: () => void }) {
  const { t } = useTranslation(); const [note, setNote] = useState(''); const run = useIdempotent<object, unknown>(`/stock/corrections/${c._id}/decision`, () => { toast.success(t(approve ? 'corrections.approved' : 'corrections.rejected')); onClose() }); const label = t(approve ? 'corrections.approve' : 'corrections.reject')
  // The server accepts one decision per request, so a fresh key per click cannot apply it twice.
  return <Confirm danger={!approve} title={label} message={t(approve ? 'corrections.approveText' : 'corrections.rejectText')} action={label} busy={run.isPending} error={run.error} onClose={onClose} onConfirm={() => run.mutate({ body: { decision: approve ? 'APPROVE' : 'REJECT', note: note.trim() }, key: newKey() })}><Field label={t('field.note')} optional>{(a) => <Input {...a} value={note} maxLength={300} onChange={(e) => setNote(e.target.value)} />}</Field></Confirm>
}
export default function Corrections() {
  const { t } = useTranslation(); const f = useFilters(); const admin = useIsAdmin(); const status = STATUSES.find((s) => s === f.get('status')) ?? 'PENDING'; const [decide, setDecide] = useState<{ c: Correction; approve: boolean } | null>(null)
  const q = useQuery<{ items: Correction[]; meta: PageMeta }, ApiError>({ queryKey: ['movements', 'corrections', status, f.page], queryFn: ({ signal }) => getPage('/stock/corrections', { status, page: f.page }, signal), placeholderData: keepPreviousData })
  return (
    <>
      <PageHeader title={t('nav.corrections')} subtitle={t('corrections.intro')} /><div className="mb-4"><Segmented label={t('field.status')} value={status} onChange={(s) => f.set({ status: s })} options={STATUSES.map((s) => ({ value: s, label: t(`corrections.status.${s}`) }))} /></div>
      {q.isPending ? <ListSkeleton rows={3} /> : q.isError ? <ErrorState error={q.error} onRetry={() => void q.refetch()} /> : q.data.items.length === 0 ? <Empty title={t('corrections.empty')} /> : <>
        <ul className="space-y-3">{q.data.items.map((c) => <li key={c._id} className="panel flex flex-wrap items-start justify-between gap-4 p-5">
          <div className="min-w-0 flex-1 basis-64"><p className="font-bold">{c.kind === 'REVERSAL' ? t('corrections.cancelTitle', { reference: c.operationReference }) : c.productName}</p>{c.product && <p className="num"><strong>{fmtSigned(c.quantity)} {unitName(c.product.baseUnit, c.quantity)}</strong> <span className="text-muted">· {t('bulk.inStock', { quantity: fmtQty(c.product.currentStock, c.product.baseUnit) })}</span></p>}<p className="mt-1 break-words">{c.reason}</p><p className="mt-1 text-sm text-muted">{c.requestedByName} · {fmtDateTime(c.createdAt)}</p>{c.decidedAt && <p className="text-sm text-muted">{t(`corrections.status.${c.status}`)} : {c.decidedByName} · {fmtDateTime(c.decidedAt)}{c.decisionNote && ` · ${c.decisionNote}`}</p>}</div>
          {c.status === 'PENDING' && admin ? <div className="flex gap-2"><Button variant="secondary" onClick={() => setDecide({ c, approve: false })}>{t('corrections.reject')}</Button><Button onClick={() => setDecide({ c, approve: true })}>{t('corrections.approve')}</Button></div> : <Badge tone={c.status === 'APPROVED' ? 'ok' : c.status === 'PENDING' ? 'warn' : 'danger'}>{t(`corrections.status.${c.status}`)}</Badge>}</li>)}</ul>
        <Pagination meta={q.data.meta} onPage={(page) => f.set({ page })} /></>}
      {decide && <Decide {...decide} onClose={() => setDecide(null)} />}
    </>
  )
}
