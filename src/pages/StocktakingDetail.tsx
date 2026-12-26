import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { AlertTriangle, ScanLine, Search } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useParams } from 'react-router-dom'
import { toast } from 'sonner'
import { ExportButtons } from '../components/ExportButtons'
import { Delta } from '../components/MovementBits'
import { QuantityInput, type Quantity } from '../components/QuantityInput'
import { Scanner } from '../components/Scanner'
import { StocktakingBadge } from '../components/StocktakingBadge'
import { Actions, Badge, Button, Checkbox, Confirm, Dialog, Empty, ErrorNote, ErrorState, Field, IconButton, Input, ListSkeleton, PageHeader, Pagination, Segmented } from '../components/ui'
import { get, getPage, send, toApiError, type ApiError } from '../lib/api'
import { useErrorText } from '../lib/errors'
import { fmtNumber, fmtQty, parseCount } from '../lib/format'
import { useDebounced, useFilters } from '../lib/hooks'
import { STOCK_KEYS, useAction } from '../lib/queries'
import type { PageMeta, Product, StocktakingDetails, StocktakingItem } from '../lib/types'
import { useCanWrite, useIsAdmin } from '../stores/session'

function CountDialog({ session, item, onClose }: { session: string; item: StocktakingItem; onClose: () => void }) {
  const { t } = useTranslation(); const [q, setQ] = useState<Quantity>({ packages: item.entered?.packages ? String(item.entered.packages) : '', pieces: item.entered ? String(item.entered.pieces) : '' }); const [note, setNote] = useState(item.note); const [version, setVersion] = useState(item.liveVersion); const [moved, setMoved] = useState(false); const packages = parseCount(q.packages); const pieces = parseCount(q.pieces)
  const save = useAction(() => send('put', `/stocktaking/${session}/items/${item.product}`, { packages, pieces, seenVersion: version, note: note.trim() }), ['stocktaking'], onClose)
  // Stock moved while the person was counting: the figure proves nothing, so it is cleared and counted again.
  const submit = () => save.mutate(undefined, { onError: (e) => { if (e.code === 'COUNT_AMBIGUOUS' && typeof e.details.liveVersion === 'number') { setVersion(e.details.liveVersion); setQ({ packages: '', pieces: '' }); setMoved(true); save.reset() } } })
  return (
    <Dialog title={item.productName} onClose={onClose}><form className="space-y-4" onSubmit={(e) => { e.preventDefault(); submit() }}>
      <p className="text-muted">{t('stocktaking.countText')}</p>{moved && <p role="alert" className="flex gap-2 rounded-lg bg-warn-soft p-3 text-sm font-medium text-warn"><AlertTriangle className="size-5 shrink-0" />{t('stocktaking.ambiguous')}</p>}
      <QuantityInput product={item} value={q} onChange={setQ} autoFocus /><Field label={t('field.note')} optional>{(a) => <Input {...a} value={note} maxLength={200} onChange={(e) => setNote(e.target.value)} />}</Field><ErrorNote error={save.error} />
      <Actions><Button variant="secondary" onClick={onClose}>{t('common.cancel')}</Button><Button type="submit" busy={save.isPending} disabled={Number.isNaN(packages + pieces) || (q.packages === '' && q.pieces === '')}>{t('stocktaking.save')}</Button></Actions>
    </form></Dialog>
  )
}
type Act = 'submit' | 'approve' | 'reject' | 'reopen' | 'cancel'
const FILTERS = ['ALL', 'UNCOUNTED', 'COUNTED', 'DIFFERENT'] as const
export default function StocktakingDetail() {
  const { id = '' } = useParams(); const { t } = useTranslation(); const f = useFilters(); const text = useErrorText(); const canWrite = useCanWrite(); const admin = useIsAdmin()
  const [counting, setCounting] = useState<StocktakingItem | null>(null); const [act, setAct] = useState<Act | null>(null); const [note, setNote] = useState(''); const [accept, setAccept] = useState(false); const [scanning, setScanning] = useState(false); const [search, setSearch] = useState(''); const term = useDebounced(search); const filter = FILTERS.find((x) => x === f.get('filter')) ?? 'ALL'
  const s = useQuery<StocktakingDetails, ApiError>({ queryKey: ['stocktaking', id], queryFn: () => get(`/stocktaking/${id}`) })
  const items = useQuery<{ items: StocktakingItem[]; meta: PageMeta }, ApiError>({ queryKey: ['stocktaking', id, 'items', filter, term, f.page], queryFn: ({ signal }) => getPage(`/stocktaking/${id}/items`, { filter, search: term, page: f.page, limit: 25 }, signal), placeholderData: keepPreviousData })
  const run = useAction((a: Act) => send('post', `/stocktaking/${id}/${a}`, a === 'approve' ? { note: note.trim(), acceptMoved: accept } : a === 'reject' ? { note: note.trim() } : {}), ['stocktaking', ...STOCK_KEYS], () => { setAct(null); setNote(''); toast.success(t('common.saved')) })
  if (s.isError) return <ErrorState error={s.error} onRetry={() => void s.refetch()} />
  if (!s.data) return <ListSkeleton />
  const d = s.data; const open = d.status === 'DRAFT' || d.status === 'IN_PROGRESS'; const n = d.figures; const total = n.counted + n.uncounted
  const scanned = async (code: string) => { setScanning(false); try { const p = await get<Product>('/products/lookup', { code }); const r = await getPage<StocktakingItem>(`/stocktaking/${id}/items`, { productId: p.id }); if (r.items[0]) setCounting(r.items[0]); else toast.error(t('stocktaking.notInScope')) } catch (e) { toast.error(text(toApiError(e))) } }
  const row = (i: StocktakingItem) => <><span className="min-w-0 flex-1"><span className="block font-semibold break-words">{i.productName}</span><span className="block text-[13px] text-muted">{[i.sku, i.countedByName, i.note].filter(Boolean).join(' · ')}</span></span>{i.counted === null ? <Badge>{t('stocktaking.toCount')}</Badge> : <span className="num text-right"><span className="block font-bold">{fmtQty(i.counted, i.baseUnit)}</span><span className="block text-[13px] text-muted">{t('stocktaking.system', { value: fmtNumber(i.expected ?? 0) })} · {i.difference ? <Delta n={i.difference} className={i.difference < 0 ? 'text-danger' : ''} /> : t('stocktaking.exact')}</span></span>}</>
  return (
    <>
      <PageHeader title={d.title} back={{ to: '/stocktaking', label: t('nav.stocktaking') }} subtitle={<span className="flex flex-wrap items-center gap-2">{d.reference} · {d.categoryName || t('filter.allProducts')} <StocktakingBadge status={d.status} /></span>}><ExportButtons report="stocktaking" params={{ sessionId: id }} />{canWrite && open && <Button disabled={n.counted === 0} onClick={() => setAct('submit')}>{t('stocktaking.submit')}</Button>}{canWrite && d.status === 'REJECTED' && <Button onClick={() => setAct('reopen')}>{t('stocktaking.confirm.reopen.action')}</Button>}{admin && d.status === 'PENDING_APPROVAL' && <><Button variant="secondary" onClick={() => setAct('reject')}>{t('corrections.reject')}</Button><Button onClick={() => setAct('approve')}>{t('corrections.approve')}</Button></>}</PageHeader>
      <dl className="num panel mb-3 grid grid-cols-2 sm:grid-cols-4">{([[t('stocktaking.counted'), `${fmtNumber(n.counted)} / ${fmtNumber(total)}`], [t('stocktaking.missing'), fmtNumber(n.negative)], [t('stocktaking.surplus'), fmtNumber(n.positive)], [t('stocktaking.accuracy'), n.accuracy === null ? '–' : `${fmtNumber(n.accuracy, 1)} %`]] as const).map(([k, v]) => <div key={k} className="p-4"><dt className="text-sm text-muted">{k}</dt><dd className="text-xl font-bold">{v}</dd></div>)}</dl>
      {open && <progress className="mb-4 h-2 w-full accent-[var(--chart-in)]" value={n.counted} max={total} aria-label={t('stocktaking.counted')} />}{d.decisionNote && <p className="mb-4 rounded-lg bg-sunken p-3">{d.decidedByName} : {d.decisionNote}</p>}
      {d.moved.length > 0 && <div className="mb-4 rounded-xl bg-warn-soft p-4 text-warn"><p className="flex gap-2 font-semibold"><AlertTriangle className="size-5 shrink-0" />{t('stocktaking.moved', { count: d.moved.length })}</p><p className="mt-1 text-sm">{d.moved.slice(0, 8).map((m) => m.productName).join(', ')}{d.moved.length > 8 && '…'}</p></div>}
      <div className="mb-3 flex flex-wrap gap-2"><div className="relative min-w-52 flex-1"><Search aria-hidden className="absolute top-3 left-3 size-5 text-muted" /><Input type="search" aria-label={t('products.searchPlaceholder')} placeholder={t('products.searchPlaceholder')} value={search} onChange={(e) => { setSearch(e.target.value); f.set({}) }} className="pl-10" /></div>{canWrite && open && <IconButton label={t('scan.title')} className="border border-line bg-surface" onClick={() => setScanning(true)}><ScanLine /></IconButton>}<Segmented label={t('common.filter')} value={filter} onChange={(v) => f.set({ filter: v })} options={FILTERS.map((v) => ({ value: v, label: t(`stocktaking.filter.${v}`) }))} /></div>
      {items.isPending ? <ListSkeleton /> : items.isError ? <ErrorState error={items.error} onRetry={() => void items.refetch()} /> : items.data.items.length === 0 ? <Empty title={t('products.noMatch')} /> : <><ul className="panel divide-y divide-line">{items.data.items.map((i) => <li key={i._id}>{canWrite && open ? <button type="button" onClick={() => setCounting(i)} className="flex w-full items-center gap-3 p-4 text-left hover:bg-sunken">{row(i)}</button> : <div className="flex items-center gap-3 p-4">{row(i)}</div>}</li>)}</ul><Pagination meta={items.data.meta} onPage={(page) => f.set({ page })} /></>}
      {canWrite && ['DRAFT', 'IN_PROGRESS', 'REJECTED'].includes(d.status) && <Button variant="ghost" className="mt-6 text-danger" onClick={() => setAct('cancel')}>{t('stocktaking.confirm.cancel.title')}</Button>}
      {counting && <CountDialog key={counting._id} session={id} item={counting} onClose={() => setCounting(null)} />}{scanning && <Scanner onCode={(c) => void scanned(c)} onClose={() => setScanning(false)} />}
      {act && <Confirm danger={act === 'cancel' || act === 'reject'} disabled={act === 'reject' && !note.trim()} title={t(`stocktaking.confirm.${act}.title`)} message={act === 'submit' && n.uncounted > 0 ? t('stocktaking.uncounted', { count: n.uncounted }) : t(`stocktaking.confirm.${act}.text`)} action={t(`stocktaking.confirm.${act}.action`)} busy={run.isPending} error={run.error} onClose={() => { setAct(null); run.reset() }} onConfirm={() => run.mutate(act)}>{(act === 'approve' || act === 'reject') && <Field label={act === 'reject' ? t('operation.reason') : t('field.note')} optional={act === 'approve'}>{(a) => <Input {...a} value={note} maxLength={300} onChange={(e) => setNote(e.target.value)} />}</Field>}{act === 'approve' && d.moved.length > 0 && <Checkbox label={t('stocktaking.acceptMoved')} hint={t('stocktaking.acceptMovedHint')} checked={accept} onChange={(e) => setAccept(e.target.checked)} />}</Confirm>}
    </>
  )
}
