import { useInfiniteQuery } from '@tanstack/react-query'
import { Layers, Undo2 } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { CancelOperation, Delta, MovementTypeText } from '../components/MovementBits'
import { Badge, Button, Empty, ErrorState, IconButton, Input, LinkButton, ListSkeleton, PageHeader, Select, TableWrap, Td, Th } from '../components/ui'
import { getCursor, type ApiError } from '../lib/api'
import { fmtDateTime, fmtNumber, movementName, packageName, unitName } from '../lib/format'
import { useFilters } from '../lib/hooks'
import { useCategories } from '../lib/queries'
import { MOVEMENT_TYPES, type Movement } from '../lib/types'
import { useCanWrite } from '../stores/session'

type Page = { items: Movement[]; nextCursor: string | null }
const entered = (m: Movement) => (m.entered.packages > 0 && m.entered.packageType ? `${fmtNumber(m.entered.packages)} ${packageName(m.entered.packageType, m.entered.packages)}${m.entered.pieces ? ` + ${fmtNumber(m.entered.pieces)}` : ''} (×${m.entered.unitsPerPackage})` : '')
export default function Movements() {
  const { t } = useTranslation(); const f = useFilters(); const canWrite = useCanWrite(); const categories = useCategories(); const [cancel, setCancel] = useState<Movement | null>(null); const filters = { type: f.get('type'), categoryId: f.get('categoryId'), productId: f.get('productId'), from: f.get('from'), to: f.get('to') }
  const q = useInfiniteQuery<Page, ApiError, { pages: Page[] }, unknown[], string>({ queryKey: ['movements', filters], queryFn: ({ pageParam, signal }) => getCursor('/movements', { ...filters, cursor: pageParam, limit: 30 }, signal), initialPageParam: '', getNextPageParam: (l) => l.nextCursor }); const rows = q.data?.pages.flatMap((p) => p.items) ?? []
  const cancelButton = (m: Movement) => (m.reversed ? <Badge>{t('movements.reversed')}</Badge> : canWrite && m.type !== 'REVERSAL' ? <IconButton label={t('corrections.cancelTitle', { reference: m.reference })} onClick={() => setCancel(m)}><Undo2 /></IconButton> : null)
  return (
    <>
      <PageHeader title={t('nav.movements')}>{canWrite && <LinkButton to="/operations/new" variant="primary"><Layers />{t('bulk.title')}</LinkButton>}</PageHeader>
      <div className="mb-4 grid grid-cols-2 gap-2 lg:grid-cols-4"><Select aria-label={t('field.type')} value={filters.type} onChange={(e) => f.set({ type: e.target.value })}><option value="">{t('filter.allTypes')}</option>{MOVEMENT_TYPES.map((x) => <option key={x} value={x}>{movementName(x)}</option>)}</Select><Select aria-label={t('field.category')} value={filters.categoryId} onChange={(e) => f.set({ categoryId: e.target.value })}><option value="">{t('filter.allCategories')}</option>{categories.data?.map((c) => <option key={c._id} value={c._id}>{c.name}</option>)}</Select><Input type="date" aria-label={t('period.from')} value={filters.from} max={filters.to || undefined} onChange={(e) => f.set({ from: e.target.value })} /><Input type="date" aria-label={t('period.to')} value={filters.to} min={filters.from || undefined} onChange={(e) => f.set({ to: e.target.value })} /></div>
      {q.isPending ? <ListSkeleton /> : q.isError ? <ErrorState error={q.error} onRetry={() => void q.refetch()} /> : rows.length === 0 ? <Empty title={t('movements.empty')} /> : <>
        <ul className="panel divide-y divide-line md:hidden">{rows.map((m) => <li key={m._id} className="flex items-start gap-2 p-4"><div className="min-w-0 flex-1"><Link to={`/products/${m.product}`} className="font-semibold break-words">{m.productName}</Link><p className="text-sm"><MovementTypeText m={m} />{entered(m) && ` · ${entered(m)}`}</p>{m.reason && <p className="text-sm break-words text-muted">{m.reason}</p>}<p className="text-[13px] text-muted">{fmtDateTime(m.createdAt)} · {m.reference} · {m.userName}</p></div><div className="flex flex-col items-end"><Delta n={m.quantity} className="text-lg" /><span className="num text-[13px] whitespace-nowrap text-muted">= {fmtNumber(m.stockAfter)}</span>{cancelButton(m)}</div></li>)}</ul>
        <div className="hidden md:block"><TableWrap label={t('nav.movements')}><table className="w-full"><thead><tr><Th>{t('field.date')}</Th><Th>{t('field.product')}</Th><Th>{t('field.type')}</Th><Th right>{t('field.quantity')}</Th><Th right>{t('field.balance')}</Th><Th>{t('field.description')}</Th><Th>{t('field.user')}</Th><Th /></tr></thead><tbody className="divide-y divide-line">{rows.map((m) => <tr key={m._id}><Td className="whitespace-nowrap">{fmtDateTime(m.createdAt)}<span className="block text-[13px] text-muted">{m.reference}</span></Td><Td><Link to={`/products/${m.product}`} className="font-semibold hover:underline">{m.productName}</Link></Td><Td><MovementTypeText m={m} /></Td><Td right><Delta n={m.quantity} />{entered(m) && <span className="block text-[13px] text-muted">{entered(m)}</span>}</Td><Td right>{fmtNumber(m.stockAfter)} <span className="text-[13px] text-muted">{unitName(m.baseUnit, m.stockAfter)}</span></Td><Td className="max-w-56 break-words">{m.reason}{m.externalReference && <span className="block text-[13px] text-muted">{m.externalReference}</span>}</Td><Td>{m.userName}</Td><Td right>{cancelButton(m)}</Td></tr>)}</tbody></table></TableWrap></div>
        {q.hasNextPage && <div className="mt-4 text-center"><Button variant="secondary" busy={q.isFetchingNextPage} onClick={() => void q.fetchNextPage()}>{t('common.loadMore')}</Button></div>}</>}
      {cancel && <CancelOperation operation={cancel.operation} reference={cancel.reference} onClose={() => setCancel(null)} />}
    </>
  )
}
