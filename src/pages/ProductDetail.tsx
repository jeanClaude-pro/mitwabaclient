import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { Archive, ArchiveRestore, Pencil, SlidersHorizontal } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useParams } from 'react-router-dom'
import { toast } from 'sonner'
import { ExportButtons } from '../components/ExportButtons'
import { Delta, MovementTypeText } from '../components/MovementBits'
import { PeriodFilter } from '../components/PeriodFilter'
import { ProductImage, StockFigure } from '../components/ProductBits'
import { QuantityInput, type Quantity } from '../components/QuantityInput'
import { Actions, Badge, Button, Confirm, Dialog, ErrorNote, ErrorState, Field, Input, LinkButton, ListSkeleton, PageHeader, Pagination, Segmented, StockBadge, TableWrap, Td, Th } from '../components/ui'
import { get, newKey, send, type ApiError } from '../lib/api'
import { fmtDateTime, fmtDay, fmtMoney, fmtNumber, fmtQty, fmtSigned, packageName, parseCount, unitName } from '../lib/format'
import { useFilters } from '../lib/hooks'
import { useAction, useIdempotent } from '../lib/queries'
import { DIRECT_OPERATIONS, type Product, type StockSheet } from '../lib/types'
import { useCanWrite } from '../stores/session'
import { useUi } from '../stores/ui'

function CorrectionDialog({ product, onClose }: { product: Product; onClose: () => void }) {
  const { t } = useTranslation(); const [q, setQ] = useState<Quantity>({ packages: '', pieces: '' }); const [direction, setDirection] = useState<'IN' | 'OUT'>('OUT'); const [reason, setReason] = useState(''); const [key, setKey] = useState(newKey)
  const packages = parseCount(q.packages); const pieces = parseCount(q.pieces); const run = useIdempotent<object, unknown>('/stock/corrections', () => { toast.success(t('corrections.requested')); onClose() }); const changed = () => { if (run.isError) { setKey(newKey()); run.reset() } }
  return (
    <Dialog title={t('corrections.request')} onClose={onClose}><form className="space-y-4" onSubmit={(e) => { e.preventDefault(); run.mutate({ body: { kind: 'ADJUSTMENT', productId: product.id, direction, packages, pieces, reason: reason.trim() }, key }) }}>
      <p className="text-muted">{t('corrections.requestText')}</p><Segmented label={t('corrections.direction')} value={direction} onChange={(d) => { changed(); setDirection(d) }} options={[{ value: 'OUT', label: t('corrections.less') }, { value: 'IN', label: t('corrections.more') }]} />
      <QuantityInput product={product} value={q} onChange={(v) => { changed(); setQ(v) }} autoFocus /><Field label={t('operation.reason')}>{(a) => <Input {...a} value={reason} maxLength={300} onChange={(e) => { changed(); setReason(e.target.value) }} placeholder={t('operation.reasonPlaceholder')} />}</Field>
      <ErrorNote error={run.error} /><Actions><Button variant="secondary" onClick={onClose}>{t('common.cancel')}</Button><Button type="submit" busy={run.isPending} disabled={!(packages + pieces > 0) || reason.trim().length < 3}>{t('corrections.send')}</Button></Actions>
    </form></Dialog>
  )
}
export default function ProductDetail() {
  const { id = '' } = useParams(); const { t } = useTranslation(); const f = useFilters(); const canWrite = useCanWrite(); const open = useUi((s) => s.openOperation); const [dialog, setDialog] = useState<'correct' | 'archive' | null>(null)
  const range = { period: f.get('period') || 'month', from: f.get('from'), to: f.get('to') }
  const q = useQuery<StockSheet, ApiError>({ queryKey: ['sheet', id, range, f.page], queryFn: ({ signal }) => get(`/reports/sheet/${id}`, { ...range, page: f.page, limit: 25 }, signal), placeholderData: keepPreviousData })
  const archive = useAction((action: 'archive' | 'restore') => send<Product>('post', `/products/${id}/${action}`), ['products', 'sheet', 'product', 'dashboard', 'notifications'], (p) => { toast.success(t(p.status === 'ARCHIVED' ? 'products.archivedDone' : 'products.restoredDone')); setDialog(null) })
  if (q.isError && !q.data) return <><PageHeader title={t('sheet.title')} back={{ to: '/products', label: t('nav.products') }} /><ErrorState error={q.error} onRetry={() => void q.refetch()} /></>
  if (!q.data) return <ListSkeleton />
  const { product: p, figures: s, rows, period } = q.data; const active = p.status === 'ACTIVE'
  const facts: [string, string | null | undefined][] = [
    [t('field.sku'), p.sku], [t('field.barcode'), p.barcode], [t('field.category'), p.category?.name], [t('field.supplier'), p.supplier?.name], [t('field.packageType'), p.packageType && `${packageName(p.packageType)} · ${fmtQty(p.unitsPerPackage, p.baseUnit)}`], [t('field.minStock'), fmtQty(p.minStock, p.baseUnit)],
    [t('field.price'), p.priceMinor !== null ? `${fmtMoney(p.priceMinor, p.currency)} / ${unitName(p.baseUnit, 1)}` : null], [t('field.packagePrice'), p.packagePriceMinor !== null && p.packageType ? `${fmtMoney(p.packagePriceMinor, p.currency)} / ${packageName(p.packageType)}` : null],
    [t('field.averageCost'), p.averageCostMinor !== null ? fmtMoney(p.averageCostMinor, p.currency) : null], [t('field.stockValue'), p.stockValueMinor !== null ? fmtMoney(p.stockValueMinor, p.currency) : null],
  ]
  return (
    <>
      <PageHeader title={p.name} back={{ to: '/products', label: t('nav.products') }}>{canWrite && <><LinkButton to={`/products/${p.id}/edit`}><Pencil />{t('common.edit')}</LinkButton>{active ? <Button variant="secondary" onClick={() => setDialog('archive')}><Archive />{t('products.archive')}</Button> : <Button variant="secondary" busy={archive.isPending} onClick={() => archive.mutate('restore')}><ArchiveRestore />{t('products.restore')}</Button>}</>}</PageHeader>
      <div className="mb-8 grid gap-3 lg:grid-cols-[1.2fr_1fr]">
        <section className="panel p-5"><div className="flex items-start gap-4"><ProductImage imageKey={p.imageKey} name={p.name} className="size-24" /><div><p className="mb-1 text-muted">{t('products.available')}</p><StockFigure product={p} large /><p className="mt-2">{active ? <StockBadge status={p.stockStatus} /> : <Badge>{t('products.archived')}</Badge>}</p></div></div>
          {canWrite && active && <><div className="mt-5 grid grid-cols-2 gap-2 sm:grid-cols-4">{DIRECT_OPERATIONS.map((o) => <Button key={o} variant={o === 'SALE' ? 'primary' : 'secondary'} className="px-2 py-1.5 text-sm leading-tight" onClick={() => open({ product: p, type: o })}>{t(`action.${o}`)}</Button>)}</div><Button variant="ghost" className="mt-2 text-sm" onClick={() => setDialog('correct')}><SlidersHorizontal />{t('corrections.request')}</Button></>}</section>
        <section className="panel p-5"><dl className="space-y-2">{facts.filter(([, v]) => v).map(([k, v]) => <div key={k} className="flex justify-between gap-5"><dt className="text-muted">{k}</dt><dd className="num text-right font-medium break-words">{v}</dd></div>)}</dl>{p.description && <p className="mt-4 border-t border-line pt-4 whitespace-pre-line">{p.description}</p>}</section>
      </div>
      <section aria-labelledby="sheet">
        <div className="mb-3 flex flex-wrap items-end justify-between gap-3"><div><h2 id="sheet" className="text-xl font-bold">{t('sheet.title')}</h2><p className="text-sm text-muted">{fmtDay(period.from)} – {fmtDay(period.to)}</p></div><div className="flex gap-2"><ExportButtons report="stock-sheet" params={{ productId: p.id, ...range }} /></div></div>
        <div className="mb-3"><PeriodFilter value={range} onChange={(v) => f.set({ ...v })} /></div>
        <dl className="num panel mb-3 grid grid-cols-2 sm:grid-cols-5">{([['opening', fmtNumber(s.opening)], ['incoming', fmtNumber(s.incoming)], ['outgoing', fmtNumber(s.outgoing)], ['closing', fmtNumber(s.closing)], ['discrepancies', fmtSigned(s.discrepancies)]] as const).map(([k, v]) => <div key={k} className="p-4"><dt className="text-sm text-muted">{t(`sheet.${k}`)}</dt><dd className="text-xl font-bold">{v}</dd></div>)}</dl>
        {rows.length === 0 ? <p className="panel p-8 text-center text-muted">{t('sheet.empty')}</p> : <>
          <ul className="panel divide-y divide-line md:hidden">{rows.map((r) => <li key={r._id} className="flex justify-between gap-3 p-4"><div className="min-w-0"><p className="font-semibold"><MovementTypeText m={r} /></p><p className="text-[13px] text-muted">{fmtDateTime(r.date)} · {r.reference}</p>{r.description && <p className="text-sm break-words">{r.description}</p>}<p className="text-[13px] text-muted">{r.user}</p></div><div className="text-right"><Delta n={r.incoming - r.outgoing} /><p className="num text-[13px] text-muted">= {fmtNumber(r.balance)}</p></div></li>)}</ul>
          <div className="hidden md:block"><TableWrap label={t('sheet.title')}><table className="w-full"><thead><tr><Th>{t('field.date')}</Th><Th>{t('field.reference')}</Th><Th>{t('field.type')}</Th><Th>{t('field.description')}</Th><Th right>{t('field.incoming')}</Th><Th right>{t('field.outgoing')}</Th><Th right>{t('field.balance')}</Th><Th>{t('field.user')}</Th></tr></thead><tbody className="divide-y divide-line">{rows.map((r) => <tr key={r._id}><Td className="whitespace-nowrap">{fmtDateTime(r.date)}</Td><Td className="whitespace-nowrap">{r.reference}</Td><Td><MovementTypeText m={r} /></Td><Td>{r.description}</Td><Td right className="font-semibold text-ok">{r.incoming ? fmtNumber(r.incoming) : ''}</Td><Td right className="font-semibold">{r.outgoing ? fmtNumber(r.outgoing) : ''}</Td><Td right className="font-bold">{fmtNumber(r.balance)}</Td><Td>{r.user}</Td></tr>)}</tbody></table></TableWrap></div>
          <Pagination meta={q.data.pagination} onPage={(page) => f.set({ page })} /></>}
      </section>
      {dialog === 'correct' && <CorrectionDialog product={p} onClose={() => setDialog(null)} />}
      {dialog === 'archive' && <Confirm title={t('products.archive')} message={t('products.archiveText')} action={t('products.archive')} busy={archive.isPending} error={archive.error} onClose={() => { setDialog(null); archive.reset() }} onConfirm={() => archive.mutate('archive')} />}
    </>
  )
}
