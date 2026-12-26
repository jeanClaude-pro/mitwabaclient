import { useQuery } from '@tanstack/react-query'
import { RefreshCw, ShieldAlert, ShieldCheck } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { Badge, Button, Confirm, ErrorNote, ErrorState, Field, Input, ListSkeleton, PageHeader, TableWrap, Td, Th } from '../components/ui'
import { get, send, type ApiError } from '../lib/api'
import { fmtDateTime, fmtNumber, fmtSigned } from '../lib/format'
import { STOCK_KEYS, useAction } from '../lib/queries'
import type { IntegrityReport } from '../lib/types'

type Mismatch = IntegrityReport['balanceMismatches'][number]
export default function Integrity() {
  const { t } = useTranslation(); const [repair, setRepair] = useState<Mismatch | null>(null); const [reason, setReason] = useState(''); const q = useQuery<IntegrityReport[], ApiError>({ queryKey: ['integrity'], queryFn: () => get('/stock/integrity', { limit: 10 }) }); const last = q.data?.[0]; const Icon = last?.healthy ? ShieldCheck : ShieldAlert
  const check = useAction(() => send('post', '/stock/integrity/check'), ['integrity', 'notifications']); const fix = useAction((m: Mismatch) => send('post', '/stock/integrity/repair', { productId: m.product, reason: reason.trim() }), ['integrity', ...STOCK_KEYS], () => { toast.success(t('integrity.repaired')); setRepair(null); setReason('') })
  return (
    <>
      <PageHeader title={t('nav.integrity')} subtitle={t('integrity.intro')}><Button busy={check.isPending} onClick={() => check.mutate(undefined)}><RefreshCw />{t('integrity.check')}</Button></PageHeader><ErrorNote error={check.error} />
      {q.isPending ? <ListSkeleton rows={2} /> : q.isError ? <ErrorState error={q.error} onRetry={() => void q.refetch()} /> : !last ? <p className="panel p-8 text-center text-muted">{t('integrity.none')}</p> : <div className="space-y-4">
        <div className={`flex gap-4 rounded-xl p-5 ${last.healthy ? 'bg-ok-soft text-ok' : 'bg-danger-soft text-danger'}`}><Icon className="size-8 shrink-0" /><div><p className="text-lg font-bold">{t(last.healthy ? 'integrity.healthy' : 'integrity.problem')}</p><p className="num">{t('integrity.checked', { products: fmtNumber(last.checkedProducts), movements: fmtNumber(last.checkedMovements) })} · {fmtDateTime(last.createdAt)}</p></div></div>
        {last.balanceMismatches.length > 0 && <TableWrap label={t('integrity.problem')}><table className="w-full"><thead><tr><Th>{t('field.product')}</Th><Th right>{t('integrity.stored')}</Th><Th right>{t('integrity.ledger')}</Th><Th right>{t('integrity.gap')}</Th><Th /></tr></thead><tbody className="divide-y divide-line">{last.balanceMismatches.map((m) => <tr key={m.product}><Td><span className="font-semibold">{m.name}</span><span className="block text-[13px] text-muted">{m.sku}</span></Td><Td right>{fmtNumber(m.stored)}</Td><Td right>{fmtNumber(m.ledger)}</Td><Td right className="font-bold text-danger">{fmtSigned(m.difference)}</Td><Td right><Button variant="secondary" onClick={() => setRepair(m)}>{t('integrity.repair')}</Button></Td></tr>)}</tbody></table></TableWrap>}
        {last.chainBreaks.length > 0 && <p className="rounded-lg bg-danger-soft p-3 text-danger">{t('integrity.chain', { count: last.chainBreaks.length })}</p>}
        <section><h2 className="mb-2 font-bold">{t('integrity.history')}</h2><ul className="panel divide-y divide-line">{q.data.map((r) => <li key={r._id} className="flex items-center justify-between gap-3 px-4 py-3"><span>{fmtDateTime(r.createdAt)}</span><Badge tone={r.healthy ? 'ok' : 'danger'}>{t(r.healthy ? 'integrity.ok' : 'integrity.issues')}</Badge></li>)}</ul></section></div>}
      {repair && <Confirm title={t('integrity.repairTitle', { name: repair.name })} message={t('integrity.repairText', { from: fmtNumber(repair.stored), to: fmtNumber(repair.ledger) })} action={t('integrity.repair')} disabled={reason.trim().length < 10} busy={fix.isPending} error={fix.error} onClose={() => { setRepair(null); fix.reset() }} onConfirm={() => fix.mutate(repair)}><Field label={t('operation.reason')} hint={t('integrity.reasonHint')}>{(a) => <Input {...a} value={reason} maxLength={300} onChange={(e) => setReason(e.target.value)} />}</Field></Confirm>}
    </>
  )
}
