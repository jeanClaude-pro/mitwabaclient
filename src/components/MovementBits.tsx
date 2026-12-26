import { clsx } from 'clsx'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { toast } from 'sonner'
import { newKey } from '../lib/api'
import { fmtDateTime, fmtNumber, fmtSigned, movementName, unitName } from '../lib/format'
import { useIdempotent } from '../lib/queries'
import type { Movement } from '../lib/types'
import { useIsAdmin } from '../stores/session'
import { Confirm, Field, Input } from './ui'

export const MovementTypeText = ({ m }: { m: Pick<Movement, 'type' | 'effectiveType'> }) => <>{movementName(m.type)}{m.type === 'REVERSAL' && ` (${movementName(m.effectiveType)})`}</>
export const Delta = ({ n, className }: { n: number; className?: string }) => <span className={clsx('num font-bold whitespace-nowrap', n > 0 && 'text-ok', className)}>{fmtSigned(n)}</span>
export function MovementLine({ m }: { m: Movement }) {
  return (
    <li><Link to={`/products/${m.product}`} className="flex min-h-14 items-center justify-between gap-3 py-2 hover:opacity-80">
      <span className="min-w-0"><span className="block truncate font-medium">{m.productName}</span><span className="block truncate text-sm text-muted"><MovementTypeText m={m} /> · {fmtDateTime(m.createdAt)}</span></span>
      <span className="shrink-0 text-right"><Delta n={m.quantity} /><span className="num block text-[13px] text-muted">= {fmtNumber(m.stockAfter)} {unitName(m.baseUnit, m.stockAfter)}</span></span>
    </Link></li>
  )
}
/** A superadmin cancels directly; a manager sends the same request for approval. */
export function CancelOperation({ operation, reference, onClose }: { operation: string; reference: string; onClose: () => void }) {
  const { t } = useTranslation(); const admin = useIsAdmin(); const [reason, setReason] = useState(''); const [key] = useState(newKey); const ok = reason.trim().length >= 3
  const run = useIdempotent<{ reason: string }, unknown>(admin ? `/stock/operations/${operation}/reverse` : '/stock/corrections', () => { toast.success(t(admin ? 'corrections.cancelled' : 'corrections.requested')); onClose() }, (b) => (admin ? b : { kind: 'REVERSAL', operationId: operation, ...b }))
  return (
    <Confirm danger={admin} disabled={!ok} title={t(admin ? 'corrections.cancelTitle' : 'corrections.requestCancel', { reference })} message={t(admin ? 'corrections.cancelText' : 'corrections.requestCancelText')} action={t(admin ? 'corrections.cancelAction' : 'corrections.send')} busy={run.isPending} error={run.error} onClose={onClose} onConfirm={() => run.mutate({ body: { reason: reason.trim() }, key })}>
      <Field label={t('operation.reason')} hint={t('operation.reasonPlaceholder')}>{(a) => <Input {...a} autoFocus value={reason} maxLength={300} onChange={(e) => setReason(e.target.value)} />}</Field>
    </Confirm>
  )
}
