import { FileDown, FileUp, Plus, Search, Zap } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { toast } from 'sonner'
import { ProductImage, StockFigure } from '../components/ProductBits'
import { Badge, Button, Empty, ErrorState, IconButton, Input, LinkButton, ListSkeleton, PageHeader, Pagination, Select, StockBadge, TableWrap, Td, Th } from '../components/ui'
import { download, toApiError } from '../lib/api'
import { useErrorText } from '../lib/errors'
import { fmtDateTime, fmtMoney, fmtNumber } from '../lib/format'
import { useDebounced, useFilters } from '../lib/hooks'
import { useCategories, useProducts, useSuppliers } from '../lib/queries'
import { useCanWrite } from '../stores/session'
import { useUi } from '../stores/ui'

export default function Products() {
  const { t, i18n } = useTranslation(); const f = useFilters(); const canWrite = useCanWrite(); const open = useUi((s) => s.openOperation); const text = useErrorText(); const categories = useCategories(); const suppliers = useSuppliers()
  const [search, setSearch] = useState(f.get('search')); const term = useDebounced(search); const [exporting, setExporting] = useState(false)
  const sort = f.get('sort') || 'name-asc'; const [by, order] = sort.split('-'); const status = f.get('status') || 'ACTIVE'; const filters = { search: term, categoryId: f.get('categoryId'), supplierId: f.get('supplierId'), stockStatus: f.get('stockStatus') }
  const q = useProducts({ ...filters, status, sort: by, order, page: f.page, limit: 25 }); const filtered = Object.values(filters).some(Boolean) || status !== 'ACTIVE'; const priced = q.data?.items.some((p) => p.currency)
  const exportList = async () => { setExporting(true); try { await download(`/reports/${filters.stockStatus === 'LOW' ? 'low-stock' : filters.stockStatus === 'OUT' ? 'out-of-stock' : 'inventory'}/export`, { format: 'xlsx', lang: i18n.language, period: 'today', search: term, categoryId: filters.categoryId, supplierId: filters.supplierId }, 'produits.xlsx') } catch (e) { toast.error(text(toApiError(e))) } finally { setExporting(false) } }
  return (
    <>
      <PageHeader title={t('nav.products')}>{canWrite && <LinkButton to="/products/import"><FileUp />{t('import.action')}</LinkButton>}<Button variant="secondary" busy={exporting} onClick={() => void exportList()}><FileDown />{t('common.export')}</Button>{canWrite && <LinkButton to="/products/new" variant="primary"><Plus />{t('products.new')}</LinkButton>}</PageHeader>
      <div className="mb-4 grid grid-cols-2 gap-2 lg:grid-cols-[2fr_1fr_1fr_1fr_1fr]">
        <div className="relative col-span-2 lg:col-span-1"><Search aria-hidden className="absolute top-3 left-3 size-5 text-muted" /><Input type="search" aria-label={t('products.searchPlaceholder')} placeholder={t('products.searchPlaceholder')} value={search} onChange={(e) => { setSearch(e.target.value); f.set({ search: e.target.value }) }} className="pl-10" /></div>
        <Select aria-label={t('field.category')} value={filters.categoryId} onChange={(e) => f.set({ categoryId: e.target.value })}><option value="">{t('filter.allCategories')}</option>{categories.data?.map((c) => <option key={c._id} value={c._id}>{c.name}</option>)}</Select>
        <Select aria-label={t('field.supplier')} value={filters.supplierId} onChange={(e) => f.set({ supplierId: e.target.value })}><option value="">{t('filter.allSuppliers')}</option>{suppliers.data?.map((s) => <option key={s._id} value={s._id}>{s.name}</option>)}</Select>
        <Select aria-label={t('field.status')} value={status === 'ARCHIVED' ? status : filters.stockStatus} onChange={(e) => f.set(e.target.value === 'ARCHIVED' ? { status: 'ARCHIVED', stockStatus: '' } : { stockStatus: e.target.value, status: '' })}><option value="">{t('filter.allStatuses')}</option>{(['IN', 'LOW', 'OUT'] as const).map((s) => <option key={s} value={s}>{t(`stockStatus.${s}`)}</option>)}<option value="ARCHIVED">{t('products.archived')}</option></Select>
        <Select aria-label={t('common.sort')} value={sort} onChange={(e) => f.set({ sort: e.target.value })}>{(['name-asc', 'quantity-asc', 'quantity-desc', 'activity-desc', 'created-desc'] as const).map((s) => <option key={s} value={s}>{t(`sort.${s}`)}</option>)}</Select>
      </div>
      {q.data?.cachedAt !== undefined && <p role="status" className="mb-3 rounded-lg bg-warn-soft px-3 py-2 text-sm font-medium text-warn">{q.data.cachedAt ? t('offline.stale', { date: fmtDateTime(new Date(q.data.cachedAt)) }) : t('offline.noCache')}</p>}
      {q.isPending ? <ListSkeleton /> : q.isError ? <ErrorState error={q.error} onRetry={() => void q.refetch()} /> : q.data.items.length === 0 ? <Empty title={filtered ? t('products.noMatch') : t('products.empty')}>{!filtered && canWrite && <><p className="mb-4">{t('products.emptyText')}</p><LinkButton to="/products/new" variant="primary"><Plus />{t('products.new')}</LinkButton></>}</Empty> : <>
        <ul className="panel divide-y divide-line lg:hidden">{q.data.items.map((p) => <li key={p.id}><Link to={`/products/${p.id}`} className="flex items-center gap-3 p-3 hover:bg-sunken"><ProductImage imageKey={p.imageKey} name="" className="size-14" /><span className="min-w-0 flex-1"><span className="line-clamp-2 leading-snug font-semibold">{p.name}</span><span className="block truncate text-[13px] text-muted">{p.category?.name}</span>{p.stockStatus !== 'IN' && p.status === 'ACTIVE' && <span className="mt-1 block"><StockBadge status={p.stockStatus} /></span>}</span><StockFigure product={p} /></Link></li>)}</ul>
        <div className="hidden lg:block"><TableWrap label={t('nav.products')}><table className="w-full"><thead><tr><Th>{t('field.product')}</Th><Th>{t('field.category')}</Th><Th right>{t('field.stock')}</Th><Th right>{t('field.minStock')}</Th>{priced && <Th right>{t('field.price')}</Th>}<Th>{t('field.status')}</Th>{canWrite && <Th />}</tr></thead><tbody className="divide-y divide-line">{q.data.items.map((p) => <tr key={p.id} className="hover:bg-sunken/60"><Td><Link to={`/products/${p.id}`} className="flex items-center gap-3"><ProductImage imageKey={p.imageKey} name="" className="size-10" /><span><span className="block font-semibold hover:underline">{p.name}</span><span className="text-[13px] text-muted">{p.sku}</span></span></Link></Td><Td>{p.category?.name}</Td><Td right><StockFigure product={p} /></Td><Td right>{fmtNumber(p.minStock)}</Td>{priced && <Td right>{p.priceMinor !== null ? fmtMoney(p.priceMinor, p.currency) : '–'}</Td>}<Td>{p.status === 'ARCHIVED' ? <Badge>{t('products.archived')}</Badge> : <StockBadge status={p.stockStatus} />}</Td>{canWrite && <Td right>{p.status === 'ACTIVE' && <IconButton label={t('operation.on', { name: p.name })} onClick={() => open({ product: p })}><Zap /></IconButton>}</Td>}</tr>)}</tbody></table></TableWrap></div>
        <Pagination meta={q.data.meta} onPage={(page) => f.set({ page })} /></>}
    </>
  )
}
