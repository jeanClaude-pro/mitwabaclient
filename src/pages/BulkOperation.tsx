import { useQueryClient } from '@tanstack/react-query'
import { CheckCircle2, Plus, X } from 'lucide-react'
import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router-dom'
import { ProductPicker } from '../components/ProductPicker'
import { QuantityInput, type Quantity } from '../components/QuantityInput'
import { Button, Dialog, ErrorNote, Field, IconButton, Input, PageHeader, Select, TableWrap, Td, Th } from '../components/ui'
import { newKey, send, toApiError, type ApiError } from '../lib/api'
import { fmtNumber, fmtQty, fmtSigned, movementName, parseCount } from '../lib/format'
import { enqueue, operationRequest } from '../lib/offline'
import { refreshStock } from '../lib/queries'
import { DIRECT_OPERATIONS, INCOMING, REASON_REQUIRED, type DirectOperation, type OperationBody, type OperationResult, type PickedProduct, type SubmissionReceipt } from '../lib/types'
import { useIsManager, useSession } from '../stores/session'

interface Line { product: PickedProduct; quantity: Quantity }
export default function BulkOperation() {
  const { t } = useTranslation(); const nav = useNavigate(); const qc = useQueryClient(); const user = useSession((s) => s.user); const manager = useIsManager()
  /** Undefined for a stock manager, who never sees it. */
  const stockOf = (l: Line) => (manager ? undefined : l.product.currentStock)
  const [type, setType] = useState<DirectOperation>('SALE'); const [lines, setLines] = useState<Line[]>([]); const [reason, setReason] = useState(''); const [external, setExternal] = useState(''); const [picking, setPicking] = useState(false); const [busy, setBusy] = useState(false); const [error, setError] = useState<ApiError | null>(null); const [result, setResult] = useState<OperationResult | null>(null); const [sent, setSent] = useState<SubmissionReceipt | null>(null); const attempt = useRef<{ key: string; content: string } | null>(null)
  const incoming = INCOMING.includes(type); const reasonNeeded = REASON_REQUIRED.includes(type); const totalOf = (l: Line) => parseCount(l.quantity.packages) * l.product.unitsPerPackage + parseCount(l.quantity.pieces)
  const bad = (l: Line) => !(totalOf(l) > 0) || (!incoming && totalOf(l) > (stockOf(l) ?? Infinity)); const ready = lines.length > 0 && !lines.some(bad) && (!reasonNeeded || reason.trim().length >= 3)
  const submit = async () => {
    if (!ready || busy || !user) return
    const body: OperationBody = { type, lines: lines.map((l) => ({ productId: l.product.id, packages: parseCount(l.quantity.packages), pieces: parseCount(l.quantity.pieces) })), ...(reason.trim() ? { reason: reason.trim() } : {}), ...(external.trim() ? { externalReference: external.trim() } : {}) }
    const content = JSON.stringify(body); if (attempt.current?.content !== content) attempt.current = { key: newKey(), content }
    const { key } = attempt.current; setBusy(true); setError(null)
    const request = operationRequest(user.role, body)
    try { if (manager) setSent(await send<SubmissionReceipt>('post', request.path, request.body, key)); else setResult(await send<OperationResult>('post', request.path, request.body, key)); void refreshStock(qc) } catch (e) {
      const err = toApiError(e)
      if (err.isNetwork) { await enqueue(user.id, key, body, t('operation.productCount', { count: lines.length })); nav('/sync'); return }
      setError(err)
      if (Array.isArray(err.details.lines)) { const fresh = new Map((err.details.lines as { productId: string; currentStock: number }[]).map((l) => [l.productId, l.currentStock])); setLines(lines.map((l) => ({ ...l, product: { ...l.product, currentStock: fresh.get(l.product.id) ?? l.product.currentStock } }))) }
    } finally { setBusy(false) }
  }
  const again = () => { setResult(null); setSent(null); setLines([]); setReason(''); setExternal(''); attempt.current = null }
  if (sent) return <><PageHeader title={t('bulk.title')} back={{ to: '/', label: t('nav.myOperations') }} /><div className="panel flex flex-wrap items-center gap-3 p-5" role="status"><CheckCircle2 className="size-9 text-ok" /><div className="min-w-0 flex-1 basis-60"><p className="text-lg font-bold">{t('submissions.sentTitle')}</p><p className="text-muted">{movementName(sent.type)} · {sent.reference}</p><p className="text-muted">{t('submissions.sentText')}</p></div><Button onClick={again}>{t('operation.another')}</Button></div></>
  if (result) return (
    <><PageHeader title={t('bulk.title')} /><div className="panel mb-4 flex flex-wrap items-center gap-3 p-5" role="status"><CheckCircle2 className="size-9 text-ok" /><div className="flex-1"><p className="text-lg font-bold">{t('operation.confirmed')}</p><p className="text-muted">{movementName(result.type)} · {result.reference}</p></div><Button onClick={again}>{t('operation.another')}</Button></div>
      <TableWrap label={result.reference}><table className="w-full"><thead><tr><Th>{t('field.product')}</Th><Th right>{t('operation.before')}</Th><Th right>{t('operation.change')}</Th><Th right>{t('operation.now')}</Th></tr></thead><tbody className="divide-y divide-line">{result.lines.map((l) => <tr key={l.movementId}><Td>{l.productName}</Td><Td right>{fmtNumber(l.stockBefore)}</Td><Td right>{fmtSigned(l.quantity)}</Td><Td right className="font-bold">{fmtNumber(l.stockAfter)}</Td></tr>)}</tbody></table></TableWrap></>
  )
  return (
    <>
      <PageHeader title={t('bulk.title')} subtitle={t('bulk.text')} back={manager ? { to: '/', label: t('nav.myOperations') } : { to: '/movements', label: t('nav.movements') }} />
      <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); void submit() }}>
        <div className="panel grid gap-4 p-5 sm:grid-cols-3">
          <Field label={t('field.type')}>{(a) => <Select {...a} value={type} onChange={(e) => setType(e.target.value as DirectOperation)}>{DIRECT_OPERATIONS.map((o) => <option key={o} value={o}>{t(`action.${o}`)}</option>)}</Select>}</Field>
          <Field label={t('operation.reason')} optional={!reasonNeeded}>{(a) => <Input {...a} value={reason} maxLength={300} onChange={(e) => setReason(e.target.value)} />}</Field><Field label={t('operation.externalReference')} optional>{(a) => <Input {...a} value={external} maxLength={80} onChange={(e) => setExternal(e.target.value)} />}</Field>
        </div>
        {lines.length > 0 && <ul className="panel divide-y divide-line">{lines.map((l, i) => { const n = totalOf(l); const stock = stockOf(l); const after = stock === undefined ? null : stock + (incoming ? n : -n); return (
          <li key={l.product.id} className="relative grid items-start gap-3 p-4 pr-14 md:grid-cols-2"><div><p className="font-semibold">{l.product.name}</p><p className="num text-sm text-muted">{stock === undefined ? l.product.sku : t('bulk.inStock', { quantity: fmtQty(stock, l.product.baseUnit) })}</p>{n > 0 && after !== null && <p className={`num text-sm font-semibold ${after < 0 ? 'text-danger' : ''}`}>{after < 0 ? t('errors.INSUFFICIENT_STOCK') : `→ ${fmtNumber(after)}`}</p>}</div><QuantityInput product={l.product} value={l.quantity} onChange={(quantity) => setLines(lines.map((x, j) => (j === i ? { ...x, quantity } : x)))} autoFocus={i === lines.length - 1} /><IconButton label={t('bulk.remove', { name: l.product.name })} className="absolute top-2 right-2" onClick={() => setLines(lines.filter((_, j) => j !== i))}><X /></IconButton></li>) })}</ul>}
        <Button variant="secondary" onClick={() => setPicking(true)} disabled={lines.length >= 200}><Plus />{t('bulk.add')}</Button><ErrorNote error={error} />
        <div className="flex justify-end"><Button type="submit" busy={busy} disabled={!ready} className="w-full sm:w-auto">{t(manager ? 'submissions.sendCount' : 'bulk.confirm', { count: lines.length })}</Button></div>
      </form>
      {picking && <Dialog title={t('bulk.add')} onClose={() => setPicking(false)}><ProductPicker exclude={lines.map((l) => l.product.id)} onPick={(product) => { if (!lines.some((l) => l.product.id === product.id)) setLines([...lines, { product, quantity: { packages: '', pieces: '' } }]); setPicking(false) }} /></Dialog>}
    </>
  )
}
