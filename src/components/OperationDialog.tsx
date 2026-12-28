import { useQueryClient } from '@tanstack/react-query'
import { AlertOctagon, ArrowRight, CheckCircle2, CloudUpload, HandCoins, Home, PackageMinus, PackagePlus, PackageX, ShieldAlert, Undo2, SearchX, type LucideIcon } from 'lucide-react'
import { clsx } from 'clsx'
import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router-dom'
import { newKey, send, toApiError, type ApiError } from '../lib/api'
import { fmtNumber, fmtPackages, fmtQty, fmtSigned, movementName, moneyText, packageName, parseCount, parseMoney, unitName } from '../lib/format'
import { enqueue, operationRequest } from '../lib/offline'
import { refreshStock, useSettings } from '../lib/queries'
import { DIRECT_OPERATIONS, INCOMING, REASON_REQUIRED, type DirectOperation, type OperationBody, type OperationResult, type PickedProduct, type SubmissionReceipt } from '../lib/types'
import { useIsManager, useSession } from '../stores/session'
import { useUi } from '../stores/ui'
import { ProductImage } from './ProductBits'
import { ProductPicker } from './ProductPicker'
import { QuantityInput, type Quantity } from './QuantityInput'
import { Actions, Button, Dialog, ErrorNote, Field, Input } from './ui'

const ICONS: Record<DirectOperation, LucideIcon> = { SALE: HandCoins, PURCHASE_RECEIPT: PackagePlus, CUSTOMER_RETURN: Undo2, SUPPLIER_RETURN: PackageMinus, DAMAGE: PackageX, LOSS: SearchX, THEFT: ShieldAlert, INTERNAL_CONSUMPTION: Home }

function OperationFlow({ initialProduct, initialType }: { initialProduct?: PickedProduct; initialType?: DirectOperation }) {
  const { t } = useTranslation(); const nav = useNavigate(); const qc = useQueryClient(); const close = useUi((s) => s.closeOperation); const user = useSession((s) => s.user); const manager = useIsManager(); const settings = useSettings()
  const [product, setProduct] = useState(initialProduct ?? null); const [type, setType] = useState(initialType ?? null); const [quantity, setQuantity] = useState<Quantity>({ packages: '', pieces: '' }); const [reason, setReason] = useState(''); const [external, setExternal] = useState(''); const [amounts, setAmounts] = useState<{ unit: string; pack: string } | null>(null)
  const [busy, setBusy] = useState(false); const [error, setError] = useState<ApiError | null>(null); const [result, setResult] = useState<OperationResult | null>(null); const [sent, setSent] = useState<SubmissionReceipt | null>(null); const [queued, setQueued] = useState(false)
  /** One key per intended operation: it changes only when the content changes. */
  const attempt = useRef<{ key: string; content: string } | null>(null)
  const reset = () => { setProduct(null); setType(null); setQuantity({ packages: '', pieces: '' }); setReason(''); setExternal(''); setAmounts(null); setError(null); setResult(null); setSent(null); setQueued(false); attempt.current = null }

  if (queued) return <div className="space-y-4 text-center"><CloudUpload className="mx-auto size-12 text-warn" /><p className="text-lg font-bold">{t('operation.queuedTitle')}</p><p className="text-muted">{t('operation.queuedText')}</p><Actions><Button variant="secondary" onClick={() => { close(); nav('/sync') }}>{t('sync.title')}</Button><Button onClick={reset}>{t('operation.another')}</Button></Actions></div>
  if (sent) return <div className="space-y-4 text-center" role="status"><CheckCircle2 className="mx-auto size-12 text-ok" /><p className="text-lg font-bold">{t('submissions.sentTitle')}</p><p className="text-muted">{movementName(sent.type)} · {sent.reference}</p><p className="text-muted">{t('submissions.sentText')}</p><Actions><Button variant="secondary" onClick={close}>{t('common.done')}</Button><Button onClick={reset}>{t('operation.another')}</Button></Actions></div>
  if (result) { const l = result.lines[0]; return (
    <div className="space-y-4">
      <div className="flex items-center gap-3" role="status"><CheckCircle2 className="size-10 shrink-0 text-ok" /><div><p className="text-lg leading-tight font-bold">{t('operation.confirmed')}</p><p className="text-muted">{movementName(result.type)} · {result.reference}</p></div></div>
      {l && <dl className="num grid grid-cols-3 gap-2 rounded-xl bg-sunken p-4 text-center">{([[t('operation.before'), fmtNumber(l.stockBefore)], [t('operation.change'), fmtSigned(l.quantity)], [t('operation.now'), fmtNumber(l.stockAfter)]] as const).map(([k, v]) => <div key={k}><dt className="text-[13px] text-muted">{k}</dt><dd className="text-xl font-bold">{v}</dd></div>)}</dl>}
      {l && fmtPackages(l.stockAfter, l) && <p className="text-center text-muted">{l.productName} : {fmtPackages(l.stockAfter, l)}</p>}
      <Actions><Button variant="secondary" onClick={close}>{t('common.done')}</Button><Button onClick={reset}>{t('operation.another')}</Button></Actions>
    </div>) }
  if (!product) return <ProductPicker onPick={setProduct} />

  /** Unknown to a stock manager, whose operation is checked against stock by the superadmin who confirms it. */
  const stock = manager ? undefined : product.currentStock
  const header = <div className="flex items-center gap-3 rounded-xl bg-sunken p-3"><ProductImage imageKey={product.imageKey} name="" /><div className="min-w-0 flex-1"><p className="font-semibold break-words">{product.name}</p>{stock === undefined ? <p className="text-sm text-muted">{product.sku}</p> : <p className="num text-sm text-muted">{t('bulk.inStock', { quantity: fmtQty(stock, product.baseUnit) })}{fmtPackages(stock, product) && ` · ${fmtPackages(stock, product)}`}</p>}{!initialProduct && <button type="button" className="min-h-8 text-left text-sm font-medium underline" onClick={() => { setProduct(null); setError(null) }}>{t('operation.changeProduct')}</button>}</div></div>
  if (!type) return <div className="space-y-4">{header}<div className="grid grid-cols-2 gap-2">{DIRECT_OPERATIONS.map((o) => { const I = ICONS[o]; return <button key={o} type="button" onClick={() => setType(o)} className={clsx('flex min-h-16 items-center gap-3 rounded-xl border border-line p-3 text-left leading-tight font-semibold hover:bg-sunken', (o === 'SALE' || o === 'PURCHASE_RECEIPT') && 'bg-ok-soft')}><I aria-hidden className="size-5 shrink-0" />{t(`action.${o}`)}</button> })}</div></div>

  const packages = parseCount(quantity.packages); const pieces = parseCount(quantity.pieces); const total = packages * product.unitsPerPackage + pieces; const valid = Number.isSafeInteger(total) && total > 0
  const after = stock === undefined ? null : stock + (INCOMING.includes(type) ? total : -total); const reasonNeeded = REASON_REQUIRED.includes(type)
  const money = !manager && !!settings?.financeEnabled && !!product.currency && ['SALE', 'CUSTOMER_RETURN', 'PURCHASE_RECEIPT'].includes(type)
  const unitAmount = amounts ? parseMoney(amounts.unit) : null; const packAmount = amounts ? parseMoney(amounts.pack) : null; const amountsBad = unitAmount === undefined || packAmount === undefined
  const ready = valid && (after === null || after >= 0) && (!reasonNeeded || reason.trim().length >= 3) && !amountsBad

  const submit = async () => {
    if (!ready || busy || !user) return
    const body: OperationBody = { type, lines: [{ productId: product.id, packages, pieces, ...(money && unitAmount != null ? { unitAmountMinor: unitAmount } : {}), ...(money && packAmount != null ? { packageAmountMinor: packAmount } : {}) }], ...(reason.trim() ? { reason: reason.trim() } : {}), ...(external.trim() ? { externalReference: external.trim() } : {}) }
    const content = JSON.stringify(body); if (attempt.current?.content !== content) attempt.current = { key: newKey(), content }
    const key = attempt.current.key
    setBusy(true); setError(null)
    const request = operationRequest(user.role, body)
    try { if (manager) setSent(await send<SubmissionReceipt>('post', request.path, request.body, key)); else setResult(await send<OperationResult>('post', request.path, request.body, key)); void refreshStock(qc) } catch (e) {
      const err = toApiError(e)
      if (err.isNetwork) { await enqueue(user.id, key, body, `${product.name} · ${fmtQty(total, product.baseUnit)}`); setQueued(true) } else {
        setError(err); const line = Array.isArray(err.details.lines) ? (err.details.lines as { currentStock?: number }[])[0] : undefined
        if (typeof line?.currentStock === 'number') { setProduct({ ...product, currentStock: line.currentStock }); void refreshStock(qc) }
      }
    } finally { setBusy(false) }
  }
  return (
    <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); void submit() }}>
      {header}
      <div className="flex items-center justify-between gap-2"><p className="text-lg font-bold">{t(`action.${type}`)}</p>{!initialType && <button type="button" className="min-h-9 text-sm font-medium text-muted underline" onClick={() => { setType(null); setError(null) }}>{t('operation.changeType')}</button>}</div>
      <QuantityInput product={product} value={quantity} onChange={setQuantity} autoFocus />
      {valid && stock !== undefined && after !== null && <div className={clsx('num flex items-center justify-center gap-3 rounded-xl p-3 text-lg font-bold', after < 0 ? 'bg-danger-soft text-danger' : 'bg-sunken')} aria-live="polite">{after < 0 ? <span className="flex items-center gap-2 text-base"><AlertOctagon className="size-5" />{t('operation.notEnough', { available: fmtQty(stock, product.baseUnit) })}</span> : <><span>{fmtNumber(stock)}</span><ArrowRight aria-hidden className="size-5 text-muted" /><span>{fmtNumber(after)}</span><span className="text-[13px] font-medium text-muted">{t('operation.estimate')}</span></>}</div>}
      <Field label={t('operation.reason')} optional={!reasonNeeded}>{(a) => <Input {...a} value={reason} maxLength={300} onChange={(e) => setReason(e.target.value)} placeholder={reasonNeeded ? t('operation.reasonPlaceholder') : ''} />}</Field>
      <details className="group"><summary className="flex min-h-11 cursor-pointer items-center text-sm font-semibold text-muted">{t('operation.more')}</summary><div className="space-y-4 pt-1">
        <Field label={t('operation.externalReference')} optional>{(a) => <Input {...a} value={external} maxLength={80} onChange={(e) => setExternal(e.target.value)} />}</Field>
        {money && product.currency && <div className="grid grid-cols-2 gap-3">
          <Field label={`${type === 'PURCHASE_RECEIPT' ? t('field.cost') : t('field.price')} / ${unitName(product.baseUnit, 1)} (${product.currency})`} error={unitAmount === undefined ? t('issues.INVALID_AMOUNT') : undefined}>{(a) => <Input {...a} inputMode="decimal" value={amounts?.unit ?? ''} placeholder={moneyText((type === 'PURCHASE_RECEIPT' ? product.costMinor : product.priceMinor) ?? null)} onChange={(e) => setAmounts({ unit: e.target.value, pack: amounts?.pack ?? '' })} />}</Field>
          {product.packageType && <Field label={`/ ${packageName(product.packageType)} (${product.currency})`} error={packAmount === undefined ? t('issues.INVALID_AMOUNT') : undefined}>{(a) => <Input {...a} inputMode="decimal" value={amounts?.pack ?? ''} placeholder={moneyText((type === 'PURCHASE_RECEIPT' ? product.packageCostMinor : product.packagePriceMinor) ?? null)} onChange={(e) => setAmounts({ unit: amounts?.unit ?? '', pack: e.target.value })} />}</Field>}
        </div>}
      </div></details>
      <ErrorNote error={error} />
      <Button type="submit" busy={busy} disabled={!ready} className="w-full text-base">{!valid ? t(manager ? 'submissions.send' : 'common.confirm') : t(manager ? 'submissions.sendWith' : 'operation.confirmWith', { quantity: fmtQty(total, product.baseUnit) })}</Button>
    </form>
  )
}
export function OperationDialog() {
  const { t } = useTranslation(); const op = useUi((s) => s.operation); const close = useUi((s) => s.closeOperation)
  return op && <Dialog title={t('operation.title')} onClose={close}><OperationFlow initialProduct={op.product} initialType={op.type} /></Dialog>
}
