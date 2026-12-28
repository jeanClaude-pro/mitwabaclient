import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { ArrowDown, ArrowLeftRight, ArrowUp, Boxes, ChevronRight, ClipboardList, Coins, FileBarChart, PackageCheck, PackageX, ShoppingCart, TrendingUp, TriangleAlert, Truck, Undo2, Users, type LucideIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link, useParams } from 'react-router-dom'
import { ExportButtons } from '../components/ExportButtons'
import { PeriodFilter } from '../components/PeriodFilter'
import { Empty, ErrorState, ListSkeleton, PageHeader, Pagination, Select, TableWrap, Td, Th } from '../components/ui'
import { get, getPage, type ApiError } from '../lib/api'
import { fmtCell, fmtDay } from '../lib/format'
import { useFilters } from '../lib/hooks'
import { useCategories, useSettings, useSuppliers } from '../lib/queries'
import { REPORT_IDS, type Report, type ReportId, type ReportRow, type Stocktaking } from '../lib/types'
import { useSession } from '../stores/session'

const RIGHT = ['qty', 'int', 'decimal', 'money', 'percent']; const SNAPSHOT = ['inventory', 'low-stock', 'out-of-stock', 'valuation']; const NOTED = ['sales', 'valuation', 'performance'] as const
const ICONS: Record<ReportId, LucideIcon> = { inventory: Boxes, movements: ArrowLeftRight, sales: ShoppingCart, receipts: PackageCheck, 'customer-returns': Undo2, 'supplier-returns': Truck, losses: FileBarChart, 'low-stock': TriangleAlert, 'out-of-stock': PackageX, performance: TrendingUp, valuation: Coins, stocktaking: ClipboardList, 'user-activity': Users }
export default function Reports() {
  const { id } = useParams(); const { t } = useTranslation(); const role = useSession((s) => s.user?.role); const finance = useSettings()?.financeEnabled
  const allowed = REPORT_IDS.filter((r) => (r !== 'user-activity' || role === 'SUPERADMIN') && (r !== 'valuation' || (finance && role !== 'VIEWER'))); const report = allowed.find((r) => r === id)
  if (report) return <View key={report} id={report} />
  return <><PageHeader title={t('nav.reports')} subtitle={t('reports.intro')} /><ul className="grid gap-3 sm:grid-cols-2">{allowed.map((r) => { const Icon = ICONS[r]; return <li key={r}><Link to={`/reports/${r}`} className="panel flex h-full items-center gap-4 p-4"><span className="flex size-11 shrink-0 items-center justify-center rounded-lg bg-sunken text-ok"><Icon aria-hidden className="size-5" /></span><span className="min-w-0 flex-1"><span className="block font-semibold">{t(`reports.${r}.title`)}</span><span className="block text-sm text-muted">{t(`reports.${r}.text`)}</span></span><ChevronRight className="size-5 shrink-0 text-muted" /></Link></li> })}</ul></>
}
function View({ id }: { id: ReportId }) {
  const { t } = useTranslation(); const f = useFilters(); const categories = useCategories(); const suppliers = useSuppliers(); const isCount = id === 'stocktaking'; const snapshot = SNAPSHOT.includes(id); const noted = NOTED.find((x) => x === id)
  const sessions = useQuery({ queryKey: ['stocktaking', 'choices'], queryFn: () => getPage<Stocktaking>('/stocktaking', { limit: 100 }), enabled: isCount }); const sessionId = isCount ? f.get('sessionId') || sessions.data?.items[0]?._id || '' : ''
  const range = { period: f.get('period') || (snapshot ? 'today' : 'month'), from: f.get('from'), to: f.get('to') }; const order = { sort: f.get('sort'), order: f.get('order') }; const scope = { categoryId: f.get('categoryId'), supplierId: f.get('supplierId'), productId: f.get('productId') }; const params = isCount ? { sessionId, ...order } : { ...range, ...scope, ...order }
  const q = useQuery<Report, ApiError>({ queryKey: ['report', id, params, f.page], queryFn: ({ signal }) => get(`/reports/${id}`, { ...params, page: f.page, limit: 25 }, signal), enabled: !isCount || !!sessionId, placeholderData: keepPreviousData }); const r = q.data; const label = (k: string) => t(`column.${k}` as 'column.product')
  const total = (row: ReportRow) => r?.columns.map((c, i) => <Td key={c.key} right={RIGHT.includes(c.type)} className="font-bold">{i === 0 ? t('reports.total') : c.key === 'unit' && row.baseUnit ? fmtCell('unit', row.baseUnit) : c.key === 'currency' && row.currency ? String(row.currency) : typeof row[c.key] === 'number' ? fmtCell(c.type, row[c.key]) : ''}</Td>)
  const subtitle = !r ? '' : r.scope === 'period' ? `${fmtDay(r.period.from)} – ${fmtDay(r.period.to)}` : r.scope === 'snapshot' ? t('reports.asOf', { date: fmtDay(r.period.to) }) : r.info?.subtitle
  return (
    <>
      <PageHeader title={t(`reports.${id}.title`)} back={{ to: '/reports', label: t('nav.reports') }} subtitle={subtitle}><ExportButtons report={id} params={params} /></PageHeader>
      <div className="mb-4 grid grid-cols-1 gap-2 sm:flex sm:flex-wrap">{isCount ? <Select aria-label={t('nav.stocktaking')} value={sessionId} onChange={(e) => f.set({ sessionId: e.target.value })} className="sm:max-w-md">{sessions.data?.items.map((s) => <option key={s._id} value={s._id}>{s.reference} — {s.title}</option>)}</Select> : <>
        <PeriodFilter value={range} onChange={(v) => f.set({ ...v })} /><Select aria-label={t('field.category')} value={scope.categoryId} onChange={(e) => f.set({ categoryId: e.target.value })} className="sm:w-auto"><option value="">{t('filter.allCategories')}</option>{categories.data?.map((c) => <option key={c._id} value={c._id}>{c.name}</option>)}</Select>{!!suppliers.data?.length && <Select aria-label={t('field.supplier')} value={scope.supplierId} onChange={(e) => f.set({ supplierId: e.target.value })} className="sm:w-auto"><option value="">{t('filter.allSuppliers')}</option>{suppliers.data.map((s) => <option key={s._id} value={s._id}>{s.name}</option>)}</Select>}</>}</div>
      {snapshot && <p className="mb-3 text-sm text-muted">{t('reports.snapshotNote')}</p>}
      {isCount && sessions.data?.items.length === 0 ? <Empty title={t('stocktaking.empty')} /> : q.isError ? <ErrorState error={q.error} onRetry={() => void q.refetch()} /> : !r ? <ListSkeleton /> : <>
        {r.info && <dl className="num panel mb-3 grid grid-cols-2 sm:grid-cols-5">{r.info.figures.map((x) => <div key={x.key} className="p-4"><dt className="text-sm text-muted">{label(x.key)}</dt><dd className="text-xl font-bold">{fmtCell(x.type, x.value)}</dd></div>)}</dl>}
        {r.rows.length === 0 ? <Empty title={t('reports.empty')} /> : <TableWrap label={t(`reports.${id}.title`)}><table className="w-full">
          <thead><tr>{r.columns.map((c) => { const on = order.sort === c.key; const desc = order.order === 'desc'; return <Th key={c.key} right={RIGHT.includes(c.type)} aria-sort={on ? (desc ? 'descending' : 'ascending') : undefined}>{c.sortable ? <button type="button" className="inline-flex min-h-8 items-center gap-1 hover:text-ink" onClick={() => f.set({ sort: c.key, order: on && !desc ? 'desc' : 'asc' })}>{label(c.key)}{on && (desc ? <ArrowDown className="size-3.5" /> : <ArrowUp className="size-3.5" />)}</button> : label(c.key)}</Th> })}</tr></thead>
          <tbody className="divide-y divide-line">{r.rows.map((row, i) => <tr key={typeof row._id === 'string' ? row._id : i}>{r.columns.map((c) => <Td key={c.key} right={RIGHT.includes(c.type)}>{fmtCell(c.type, row[c.key], row)}</Td>)}</tr>)}</tbody>
          <tfoot className="border-t-2 border-line bg-sunken/60">{r.totals.byUnit.map((x) => <tr key={String(x.baseUnit)}>{total(x)}</tr>)}{r.totals.byCurrency.map((x) => <tr key={String(x.currency)}>{total(x)}</tr>)}</tfoot></table></TableWrap>}
        <Pagination meta={r.pagination} onPage={(page) => f.set({ page })} />{noted && <p className="mt-3 text-sm text-muted">{t(`reports.note.${noted}`)}</p>}</>}
    </>
  )
}
