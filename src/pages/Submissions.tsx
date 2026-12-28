import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { Badge, Button, Confirm, Empty, ErrorState, Field, Input, ListSkeleton, PageHeader, Pagination, Segmented } from '../components/ui'
import { getPage, newKey, type ApiError } from '../lib/api'
import { fmtDateTime, fmtNumber, fmtPackages, fmtQty, movementName } from '../lib/format'
import { useFilters } from '../lib/hooks'
import { useIdempotent } from '../lib/queries'
import { INCOMING, type PageMeta, type Submission } from '../lib/types'
import { useIsAdmin } from '../stores/session'

const STATUSES = ['PENDING', 'APPROVED', 'REJECTED'] as const
const TONE = { PENDING: 'warn', APPROVED: 'ok', REJECTED: 'danger' } as const

function Lines({ s }: { s: Submission }) {
  const { t } = useTranslation(); const sign = INCOMING.includes(s.type) ? 1 : -1
  // The same product can appear on several lines: each one starts from where the previous left off.
  const rows = s.lines.map((l, i) => { const before = typeof l.currentStock === 'number' ? l.currentStock + sign * s.lines.slice(0, i).reduce((n, x) => (x.product === l.product ? n + x.quantity : n), 0) : null; return { l, before, after: before === null ? null : before + sign * l.quantity } })
  return <ul className="mt-2 space-y-1">{rows.map(({ l, before, after }, i) => { const packed = fmtPackages(l.quantity, { ...l.entered, baseUnit: l.baseUnit }); return (
    <li key={i} className="num flex flex-wrap items-baseline gap-x-2"><span className="font-semibold">{l.productName}</span><span>{fmtQty(l.quantity, l.baseUnit)}{packed && l.entered.packages > 0 && ` (${packed})`}</span>
      {before !== null && after !== null && <span className={after < 0 ? 'text-sm font-semibold text-danger' : 'text-sm text-muted'}>{after < 0 ? t('operation.notEnough', { available: fmtQty(Math.max(0, before), l.baseUnit) }) : `${t('field.stock')} : ${fmtNumber(before)} → ${fmtNumber(after)}`}</span>}</li>) })}</ul>
}
function Decide({ s, approve, onClose }: { s: Submission; approve: boolean; onClose: () => void }) {
  const { t } = useTranslation(); const [note, setNote] = useState(''); const label = t(approve ? 'submissions.approve' : 'corrections.reject')
  const run = useIdempotent<object, unknown>(`/submissions/${s._id}/decision`, () => { toast.success(t(approve ? 'submissions.approved' : 'submissions.rejected')); onClose() })
  // The server accepts one decision per submission, so a fresh key per click cannot apply it twice.
  return <Confirm danger={!approve} disabled={!approve && note.trim().length < 3} title={`${label} · ${s.reference}`} message={t(approve ? 'submissions.approveText' : 'submissions.rejectText')} action={label} busy={run.isPending} error={run.error} onClose={onClose} onConfirm={() => run.mutate({ body: { decision: approve ? 'APPROVE' : 'REJECT', ...(note.trim() ? { note: note.trim() } : {}) }, key: newKey() })}>
    <div className="rounded-xl bg-sunken p-3"><p className="font-bold">{movementName(s.type)}</p><Lines s={s} /></div>
    <Field label={t(approve ? 'field.note' : 'operation.reason')} optional={approve}>{(a) => <Input {...a} value={note} maxLength={300} onChange={(e) => setNote(e.target.value)} />}</Field>
  </Confirm>
}
/** One screen, two uses: a stock manager follows their own reports, a superadmin confirms everyone's. The server decides what each receives. */
export default function Submissions() {
  const { t } = useTranslation(); const f = useFilters(); const admin = useIsAdmin(); const status = STATUSES.find((s) => s === f.get('status')) ?? 'PENDING'; const [decide, setDecide] = useState<{ s: Submission; approve: boolean } | null>(null)
  const q = useQuery<{ items: Submission[]; meta: PageMeta }, ApiError>({ queryKey: ['submissions', status, f.page], queryFn: ({ signal }) => getPage('/submissions', { status, page: f.page }, signal), placeholderData: keepPreviousData, refetchInterval: 60_000 })
  return (
    <>
      <PageHeader title={t(admin ? 'nav.submissions' : 'nav.myOperations')} subtitle={t(admin ? 'submissions.adminIntro' : 'submissions.intro')} />
      <div className="mb-4"><Segmented label={t('field.status')} value={status} onChange={(s) => f.set({ status: s })} options={STATUSES.map((s) => ({ value: s, label: t(`submissions.status.${s}`) }))} /></div>
      {q.isPending ? <ListSkeleton rows={3} /> : q.isError ? <ErrorState error={q.error} onRetry={() => void q.refetch()} /> : q.data.items.length === 0 ? <Empty title={t('submissions.empty')} /> : <>
        <ul className="space-y-3">{q.data.items.map((s) => <li key={s._id} className="panel flex flex-wrap items-start justify-between gap-4 p-5">
          <div className="min-w-0 flex-1 basis-64"><p className="font-bold">{movementName(s.type)} <span className="font-normal text-muted">· {s.reference}</span></p><Lines s={s} />{s.reason && <p className="mt-2 break-words">{s.reason}</p>}{s.externalReference && <p className="text-sm break-words text-muted">{t('operation.externalReference')} : {s.externalReference}</p>}
            <p className="mt-1 text-sm text-muted">{s.submittedByName} · {fmtDateTime(s.createdAt)}</p>{s.decidedAt && <p className="text-sm break-words text-muted">{t(`submissions.decided.${s.status === 'APPROVED' ? 'APPROVED' : 'REJECTED'}`)} : {s.decidedByName} · {fmtDateTime(s.decidedAt)}{s.decisionNote && ` · ${s.decisionNote}`}</p>}</div>
          {admin && s.status === 'PENDING' ? <div className="flex gap-2"><Button variant="secondary" onClick={() => setDecide({ s, approve: false })}>{t('corrections.reject')}</Button><Button onClick={() => setDecide({ s, approve: true })}>{t('submissions.approve')}</Button></div> : <Badge tone={TONE[s.status]}>{t(`submissions.status.${s.status}`)}</Badge>}</li>)}</ul>
        <Pagination meta={q.data.meta} onPage={(page) => f.set({ page })} /></>}
      {decide && <Decide {...decide} onClose={() => setDecide(null)} />}
    </>
  )
}
