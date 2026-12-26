import { useInfiniteQuery } from '@tanstack/react-query'
import { Search } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Badge, Button, Empty, ErrorState, Input, ListSkeleton, PageHeader, Select } from '../components/ui'
import { getCursor, type ApiError } from '../lib/api'
import { fmtDateTime, movementName } from '../lib/format'
import { useDebounced, useFilters } from '../lib/hooks'
import { MOVEMENT_TYPES, type AuditRow } from '../lib/types'

const RESOURCES = ['SESSION', 'USER', 'PRODUCT', 'OPERATION', 'CORRECTION', 'STOCKTAKING', 'CATEGORY', 'SUPPLIER', 'SETTINGS', 'IMPORT'] as const
type Page = { items: AuditRow[]; nextCursor: string | null }
export default function Audit() {
  const { t, i18n } = useTranslation(); const f = useFilters(); const [search, setSearch] = useState(''); const filters = { search: useDebounced(search), resource: f.get('resource'), from: f.get('from'), to: f.get('to') }
  const q = useInfiniteQuery<Page, ApiError, { pages: Page[] }, unknown[], string>({ queryKey: ['audit', filters], queryFn: ({ pageParam, signal }) => getCursor('/audit', { ...filters, cursor: pageParam }, signal), initialPageParam: '', getNextPageParam: (l) => l.nextCursor }); const rows = q.data?.pages.flatMap((p) => p.items) ?? []
  const action = (a: string) => { const type = MOVEMENT_TYPES.find((m) => a === `STOCK_${m}`); const k = `auditAction.${a}`; return type ? movementName(type) : i18n.exists(k) ? t(k as 'auditAction.LOGIN') : a }
  const details = (r: AuditRow) => [r.before !== null && `${t('audit.before')} ${JSON.stringify(r.before, null, 2)}`, r.after !== null && `${t('audit.after')} ${JSON.stringify(r.after, null, 2)}`, `ID ${r.requestId}`].filter(Boolean).join('\n')
  return (
    <>
      <PageHeader title={t('nav.audit')} subtitle={t('audit.intro')} />
      <div className="mb-4 grid grid-cols-2 gap-2 lg:grid-cols-4"><div className="relative col-span-2 lg:col-span-1"><Search aria-hidden className="absolute top-3 left-3 size-5 text-muted" /><Input type="search" aria-label={t('audit.search')} placeholder={t('audit.search')} value={search} onChange={(e) => setSearch(e.target.value)} className="pl-10" /></div><Select className="col-span-2 lg:col-span-1" aria-label={t('audit.allResources')} value={filters.resource} onChange={(e) => f.set({ resource: e.target.value })}><option value="">{t('audit.allResources')}</option>{RESOURCES.map((r) => <option key={r} value={r}>{t(`auditResource.${r}`)}</option>)}</Select><Input type="date" aria-label={t('period.from')} value={filters.from} onChange={(e) => f.set({ from: e.target.value })} /><Input type="date" aria-label={t('period.to')} value={filters.to} onChange={(e) => f.set({ to: e.target.value })} /></div>
      {q.isPending ? <ListSkeleton /> : q.isError ? <ErrorState error={q.error} onRetry={() => void q.refetch()} /> : rows.length === 0 ? <Empty title={t('audit.empty')} /> : <><ul className="panel divide-y divide-line">{rows.map((r) => <li key={r._id} className="p-4"><div className="flex flex-wrap items-baseline justify-between gap-x-4"><p className="font-semibold">{action(r.action)} {r.outcome === 'FAILURE' && <Badge tone="danger">{t('audit.failure')}</Badge>}</p><p className="text-sm text-muted">{fmtDateTime(r.createdAt)}</p></div><p className="text-sm text-muted">{r.userName || t('audit.unknown')}</p>{(r.before !== null || r.after !== null) && <details><summary className="inline-flex min-h-9 cursor-pointer items-center text-sm font-medium text-muted">{t('audit.details')}</summary><pre className="overflow-x-auto rounded-lg bg-sunken p-3 text-xs">{details(r)}</pre></details>}</li>)}</ul>{q.hasNextPage && <div className="mt-4 text-center"><Button variant="secondary" busy={q.isFetchingNextPage} onClick={() => void q.fetchNextPage()}>{t('common.loadMore')}</Button></div>}</>}
    </>
  )
}
