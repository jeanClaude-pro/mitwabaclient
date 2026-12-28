import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { clsx } from 'clsx'
import { ArrowDownRight, ArrowUpRight, ChevronRight, Send } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate } from 'react-router-dom'
import { RankBars, TimeChart } from '../components/Charts'
import { MovementLine } from '../components/MovementBits'
import { PeriodFilter } from '../components/PeriodFilter'
import { ErrorState, PageHeader, Select, Skeleton, StockBadge } from '../components/ui'
import { get, type ApiError } from '../lib/api'
import { fmtDateTime, fmtDay, fmtMoney, fmtNumber, fmtQty, unitName } from '../lib/format'
import { useFilters } from '../lib/hooks'
import { usePendingSubmissions, useCategories, useProducts, useSuppliers } from '../lib/queries'
import type { BaseUnit, Dashboard as Data, UnitTotals } from '../lib/types'

const Panel = ({ title, note, children, className }: { title: string; note?: ReactNode; children: ReactNode; className?: string }) => <section className={clsx('panel min-w-0 p-5', className)}><h3 className="font-bold">{title}</h3>{note && <p className="text-sm text-muted">{note}</p>}<div className="mt-4">{children}</div></section>
const None = ({ children }: { children: ReactNode }) => <p className="py-6 text-center text-muted">{children}</p>

function Change({ now, before, goodUp }: { now: number; before: number; goodUp?: boolean }) {
  const { t } = useTranslation()
  if (!before) return <span className="text-sm text-muted">{now ? t('dashboard.noComparison') : ' '}</span>
  const pct = Math.round(((now - before) / before) * 100); const up = pct >= 0; const Icon = up ? ArrowUpRight : ArrowDownRight
  return <span className={clsx('num inline-flex items-center gap-0.5 text-sm font-semibold', pct === 0 || goodUp === undefined ? 'text-muted' : up === goodUp ? 'text-ok' : 'text-danger')}><Icon aria-hidden className="size-4" />{up ? '+' : '−'}{fmtNumber(Math.abs(pct))} %</span>
}

export default function Dashboard() {
  const { t } = useTranslation(); const nav = useNavigate(); const toConfirm = usePendingSubmissions(); const f = useFilters(); const categories = useCategories(); const suppliers = useSuppliers(); const [chosen, setUnit] = useState<BaseUnit | null>(null)
  const scope = { categoryId: f.get('categoryId'), supplierId: f.get('supplierId'), productId: f.get('productId') }; const range = { period: f.get('period') || 'month', from: f.get('from'), to: f.get('to') }; const params = { ...range, ...scope }
  const products = useProducts({ page: 1, limit: 100, sort: 'name', categoryId: scope.categoryId })
  const q = useQuery<Data, ApiError>({ queryKey: ['dashboard', params], queryFn: ({ signal }) => get('/dashboard', params, signal), placeholderData: keepPreviousData, refetchInterval: 120_000 })
  const filter = (k: keyof typeof scope, all: string, options: { id: string; name: string }[]) => <Select aria-label={all} value={scope[k]} onChange={(e) => f.set({ [k]: e.target.value, ...(k === 'categoryId' ? { productId: '' } : {}) })} className="min-h-10 py-1 sm:w-auto sm:max-w-56"><option value="">{all}</option>{options.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}</Select>
  const header = <><PageHeader title={t('nav.dashboard')} /><div className="mb-6 grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">{filter('categoryId', t('filter.allCategories'), (categories.data ?? []).map((c) => ({ id: c._id, name: c.name })))}{filter('productId', t('filter.products'), (products.data?.items ?? []).map((p) => ({ id: p.id, name: p.name })))}{!!suppliers.data?.length && filter('supplierId', t('filter.allSuppliers'), suppliers.data.map((s) => ({ id: s._id, name: s.name })))}</div></>
  if (q.isError && !q.data) return <>{header}<ErrorState error={q.error} onRetry={() => void q.refetch()} /></>
  if (!q.data) return <>{header}<div className="grid gap-3 lg:grid-cols-2"><Skeleton className="h-48 rounded-xl" /><Skeleton className="h-48 rounded-xl" /></div><Skeleton className="mt-6 h-72 rounded-xl" /></>

  const { current: c, today, period: p } = q.data
  const link = (path: string, extra: Record<string, string>) => `${path}?${new URLSearchParams(Object.entries({ ...extra, ...scope }).filter(([, v]) => v))}`
  // Figures in different units are never added together: when several exist, the reader picks one.
  const units = [...new Set([...c.stockByUnit.map((s) => s.baseUnit), ...p.totals.map((x) => x.baseUnit)])]; const unit = (chosen && units.includes(chosen) ? chosen : units[0]) ?? 'PIECE'
  const of = (rows: UnitTotals[], k: Exclude<keyof UnitTotals, 'baseUnit'>) => rows.find((r) => r.baseUnit === unit)?.[k] ?? 0; const lossOf = (rows: UnitTotals[]) => of(rows, 'damaged') + of(rows, 'lost') + of(rows, 'stolen')
  const trend = new Map(p.trend.filter((x) => x.baseUnit === unit).map((x) => [x.bucket, x])); const losses = lossOf(p.totals); const stock = c.stockByUnit.find((s) => s.baseUnit === unit)?.stock ?? 0; const byCategory = c.byCategory.filter((x) => x.baseUnit === unit); const inUnit = t('chart.in', { unit: unitName(unit) })
  const low = new Map<string, { name: string; LOW: number; OUT: number }>(); for (const x of c.byCategory) { const e = low.get(x.id) ?? { name: x.name, LOW: 0, OUT: 0 }; low.set(x.id, { name: x.name, LOW: e.LOW + x.low, OUT: e.OUT + x.out }) }
  const lowRows = [...low].filter(([, x]) => x.LOW + x.OUT > 0); const chart = { buckets: p.buckets, bucket: p.bucket, data: trend }
  return (
    <>
      {header}
      {toConfirm > 0 && <Link to="/submissions" className="panel mb-5 flex items-center gap-4 border-gold/60 p-4"><span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-gold text-[#1d1608]"><Send aria-hidden className="size-5" /></span><span className="min-w-0 flex-1"><span className="block font-bold">{t('dashboard.toConfirm', { count: toConfirm })}</span><span className="block text-sm text-muted">{t('dashboard.toConfirmText')}</span></span><ChevronRight aria-hidden className="size-5 shrink-0 text-muted" /></Link>}
      {units.length > 1 && <div className="mb-4 flex flex-wrap items-center gap-2 text-sm"><span className="text-muted">{t('dashboard.unit')}</span>{units.map((x) => <button key={x} type="button" aria-pressed={x === unit} onClick={() => setUnit(x)} className={clsx('min-h-9 rounded-lg border px-3 font-semibold', x === unit ? 'border-primary bg-primary text-primary-ink' : 'border-line bg-surface')}>{unitName(x)}</button>)}</div>}

      <section aria-labelledby="now" className="mb-8">
        <div className="mb-3 flex items-baseline justify-between gap-3"><h2 id="now" className="text-lg font-bold">{t('dashboard.now')}</h2><span className="text-sm text-muted">{fmtDateTime(c.asOf)}</span></div>
        <div className="grid gap-3 lg:grid-cols-[1.35fr_1fr]">
          <div className="brand-glow rounded-xl p-5 text-ivory"><p className="text-ivory/80">{t('dashboard.available')}</p><p className="num mt-1 text-4xl font-bold sm:text-5xl">{fmtNumber(stock)} <span className="text-lg font-medium text-ivory/75">{unitName(unit, stock)}</span></p>
            <dl className="num mt-5 grid grid-cols-3 gap-3 border-t border-white/15 pt-4">{([['sold', t('dashboard.soldToday')], ['incoming', t('dashboard.inToday')], ['outgoing', t('dashboard.outToday')]] as const).map(([k, l]) => <div key={k}><dt className="text-[13px] leading-tight text-ivory/75">{l}</dt><dd className="text-xl font-bold">{fmtNumber(of(today.totals, k))}</dd></div>)}</dl></div>
          <ul className="panel divide-y divide-line">{([['active', c.counts.active, '', ''], ['low', c.counts.LOW, 'text-warn', 'LOW'], ['out', c.counts.OUT, 'text-danger', 'OUT']] as const).map(([k, n, tone, stockStatus]) => <li key={k}><Link to={link('/products', { stockStatus })} className="flex min-h-[4.1rem] items-center justify-between gap-3 px-5 py-3 hover:bg-sunken"><span className="font-medium">{t(`dashboard.${k}`)}</span><span className="flex items-center gap-2"><span className={clsx('num text-2xl font-bold', n > 0 && tone)}>{fmtNumber(n)}</span><ChevronRight aria-hidden className="size-5 text-muted" /></span></Link></li>)}</ul>
        </div>
        {c.valuation?.filter((v) => v.currency).map((v) => <div key={v.currency} className="panel mt-3 flex flex-wrap gap-x-10 gap-y-3 p-5"><div><p className="text-sm text-muted">{t('dashboard.acquisition')}</p><p className="num text-xl font-bold">{fmtMoney(v.acquisitionValue, v.currency)}</p></div><div><p className="text-sm text-muted">{t('dashboard.potential')}</p><p className="num text-xl font-bold">{fmtMoney(v.potentialSalesValue, v.currency)}</p></div>{v.withoutCost > 0 && <p className="self-end text-sm text-warn">{t('dashboard.withoutCost', { count: v.withoutCost })}</p>}</div>)}
        <div className="mt-3 grid items-start gap-3 lg:grid-cols-2">
          <Panel title={t('dashboard.attention')}>{c.attention.length === 0 ? <None>{t('dashboard.allGood')}</None> : <ul className="-my-2 divide-y divide-line">{c.attention.map((a) => <li key={a._id}><Link to={`/products/${a._id}`} className="flex min-h-14 items-center justify-between gap-3 py-2 hover:opacity-80"><span className="min-w-0"><span className="block truncate font-medium">{a.name}</span><span className="num text-sm text-muted">{fmtQty(a.currentStock, a.baseUnit)} · {t('field.minStock')} {fmtNumber(a.minStock)}</span></span><StockBadge status={a.stockStatus} /></Link></li>)}</ul>}</Panel>
          <Panel title={t('dashboard.recent')}>{c.recent.length === 0 ? <None>{t('movements.empty')}</None> : <ul className="-my-2 divide-y divide-line">{c.recent.map((m) => <MovementLine key={m._id} m={m} />)}</ul>}</Panel>
        </div>
      </section>

      <section aria-labelledby="activity" className={clsx('mb-8', q.isPlaceholderData && 'opacity-60')}>
        <div className="mb-3 flex flex-wrap items-end justify-between gap-3"><div><h2 id="activity" className="text-lg font-bold">{t('dashboard.activity')}</h2><p className="text-sm text-muted">{fmtDay(p.from)} – {fmtDay(p.to)} · {t('dashboard.comparedTo', { from: fmtDay(p.previousFrom), to: fmtDay(p.previousTo) })}</p></div><PeriodFilter value={range} onChange={(v) => f.set({ ...v })} /></div>
        <ul className="panel mb-3 grid grid-cols-2 overflow-hidden lg:grid-cols-4">{([[t('dashboard.sold'), of(p.totals, 'sold'), of(p.previous, 'sold'), true, '/reports/sales'], [t('dashboard.in'), of(p.totals, 'incoming'), of(p.previous, 'incoming'), undefined, '/reports/receipts'], [t('dashboard.out_'), of(p.totals, 'outgoing'), of(p.previous, 'outgoing'), undefined, '/reports/movements'], [t('dashboard.losses'), losses, lossOf(p.previous), false, '/reports/losses']] as const).map(([l, n, b, good, to], i) => <li key={to} className={clsx('border-line', i % 2 === 0 && 'border-r', i < 2 && 'border-b lg:border-b-0', i === 1 && 'lg:border-r')}><Link to={link(to, range)} className="block h-full p-4 hover:bg-sunken sm:p-5"><p className="text-sm text-muted">{l}</p><p className="num text-2xl font-bold">{fmtNumber(n)}</p><Change now={n} before={b} goodUp={good} /></Link></li>)}</ul>
        <div className="grid gap-3 lg:grid-cols-2">
          <Panel title={t('chart.inOut')} note={inUnit}>{trend.size === 0 ? <None>{t('dashboard.noActivity')}</None> : <TimeChart {...chart} kind="bar" series={[{ key: 'incoming', label: t('chart.incoming'), color: 'var(--chart-in)' }, { key: 'outgoing', label: t('chart.outgoing'), color: 'var(--chart-out)' }]} />}</Panel>
          <Panel title={t('chart.sales')} note={inUnit}>{of(p.totals, 'sold') === 0 ? <None>{t('dashboard.noSales')}</None> : <TimeChart {...chart} kind="line" series={[{ key: 'sold', label: t('dashboard.sold'), color: 'var(--chart-in)' }]} />}</Panel>
          <Panel title={t('chart.top')}>{p.topProducts.length === 0 ? <None>{t('dashboard.noSales')}</None> : <RankBars rows={p.topProducts.filter((x) => x.baseUnit === unit).map((x) => ({ id: x.id, name: x.name, value: x.sold, text: fmtQty(x.sold, x.baseUnit), onOpen: () => nav(`/products/${x.id}`) }))} />}</Panel>
          <Panel title={t('chart.losses')} note={inUnit}>{losses === 0 ? <None>{t('dashboard.noLosses')}</None> : <><dl className="num mb-4 grid grid-cols-3 gap-3">{([['DAMAGE', 'damaged'], ['LOSS', 'lost'], ['THEFT', 'stolen']] as const).map(([o, k]) => <div key={k}><dt className="text-sm text-muted">{t(`op.${o}`)}</dt><dd className="text-xl font-bold">{fmtNumber(of(p.totals, k))}</dd></div>)}</dl><TimeChart {...chart} kind="bar" series={[{ key: 'losses', label: t('dashboard.losses'), color: 'var(--chart-loss)' }]} /></>}</Panel>
          {p.finance.map((m) => <Panel key={m.currency} title={t('dashboard.finance', { currency: m.currency })} note={t('dashboard.financeNote')} className="lg:col-span-2"><dl className="num grid grid-cols-2 gap-4 lg:grid-cols-4">{([[t('dashboard.salesValue'), m.salesValue], [t('dashboard.cogs'), m.costOfGoodsSold], [t('dashboard.margin'), m.grossProfit], [t('dashboard.lossValue'), m.lossValue]] as const).map(([l, n]) => <div key={l}><dt className="text-sm text-muted">{l}</dt><dd className="text-lg font-bold">{fmtMoney(n, m.currency)}</dd></div>)}</dl>{m.incompleteSales > 0 && <p className="mt-3 text-sm text-warn">{t('dashboard.incomplete', { count: m.incompleteSales })}</p>}</Panel>)}
        </div>
      </section>

      <section aria-labelledby="distribution"><h2 id="distribution" className="mb-3 text-lg font-bold">{t('dashboard.distribution')}</h2><div className="grid gap-3 lg:grid-cols-2">
        <Panel title={t('chart.byCategory')} note={inUnit}>{byCategory.length === 0 ? <None>{t('products.empty')}</None> : <RankBars rows={byCategory.slice(0, 10).map((x) => ({ id: x.id, name: x.name, value: x.stock, text: fmtNumber(x.stock), onOpen: () => nav(`/products?categoryId=${x.id}`) }))} />}</Panel>
        <Panel title={t('chart.lowByCategory')}>{lowRows.length === 0 ? <None>{t('dashboard.allGood')}</None> : <table className="num w-full"><thead><tr className="text-sm text-muted"><th scope="col" className="pb-2 text-left font-semibold">{t('field.category')}</th><th scope="col" className="pb-2 text-right font-semibold">{t('stockStatus.LOW')}</th><th scope="col" className="pb-2 text-right font-semibold">{t('stockStatus.OUT')}</th></tr></thead><tbody>{lowRows.map(([id, x]) => <tr key={id} className="border-t border-line"><td className="py-2.5 font-medium">{x.name}</td>{(['LOW', 'OUT'] as const).map((s) => <td key={s} className="py-2.5 text-right font-bold">{x[s] ? <Link className={clsx('underline', s === 'LOW' ? 'text-warn' : 'text-danger')} to={`/products?categoryId=${id}&stockStatus=${s}`}>{fmtNumber(x[s])}</Link> : <span className="font-normal text-muted">0</span>}</td>)}</tr>)}</tbody></table>}</Panel>
      </div></section>
    </>
  )
}
