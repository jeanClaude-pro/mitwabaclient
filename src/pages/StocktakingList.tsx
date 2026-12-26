import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { Plus } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate } from 'react-router-dom'
import { StocktakingBadge } from '../components/StocktakingBadge'
import { Actions, Button, Dialog, Empty, ErrorNote, ErrorState, Field, Input, ListSkeleton, PageHeader, Pagination, Select } from '../components/ui'
import { getPage, send, type ApiError } from '../lib/api'
import { fmtDateTime } from '../lib/format'
import { useFilters } from '../lib/hooks'
import { useAction, useCategories } from '../lib/queries'
import type { PageMeta, Stocktaking } from '../lib/types'
import { useCanWrite } from '../stores/session'

function Create({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation(); const nav = useNavigate(); const categories = useCategories(); const [title, setTitle] = useState(''); const [categoryId, setCategoryId] = useState('')
  const save = useAction(() => send<Stocktaking>('post', '/stocktaking', { title, categoryId: categoryId || null }), ['stocktaking'], (s) => nav(`/stocktaking/${s._id}`))
  return (
    <Dialog title={t('stocktaking.new')} onClose={onClose}><form className="space-y-4" onSubmit={(e) => { e.preventDefault(); save.mutate(undefined) }}>
      <Field label={t('field.title')}>{(a) => <Input {...a} required autoFocus maxLength={120} placeholder={t('stocktaking.titlePlaceholder')} value={title} onChange={(e) => setTitle(e.target.value)} />}</Field>
      <Field label={t('stocktaking.scope')}>{(a) => <Select {...a} value={categoryId} onChange={(e) => setCategoryId(e.target.value)}><option value="">{t('filter.allProducts')}</option>{categories.data?.map((c) => <option key={c._id} value={c._id}>{c.name}</option>)}</Select>}</Field>
      <ErrorNote error={save.error} /><Actions><Button variant="secondary" onClick={onClose}>{t('common.cancel')}</Button><Button type="submit" busy={save.isPending}>{t('stocktaking.start')}</Button></Actions>
    </form></Dialog>
  )
}
export default function StocktakingList() {
  const { t } = useTranslation(); const f = useFilters(); const canWrite = useCanWrite(); const [creating, setCreating] = useState(false)
  const q = useQuery<{ items: Stocktaking[]; meta: PageMeta }, ApiError>({ queryKey: ['stocktaking', 'list', f.page], queryFn: ({ signal }) => getPage('/stocktaking', { page: f.page }, signal), placeholderData: keepPreviousData })
  return (
    <>
      <PageHeader title={t('nav.stocktaking')}>{canWrite && <Button onClick={() => setCreating(true)}><Plus />{t('stocktaking.new')}</Button>}</PageHeader>
      {q.isPending ? <ListSkeleton rows={3} /> : q.isError ? <ErrorState error={q.error} onRetry={() => void q.refetch()} /> : q.data.items.length === 0 ? <Empty title={t('stocktaking.empty')}>{t('stocktaking.emptyText')}</Empty> : <>
        <ul className="panel divide-y divide-line">{q.data.items.map((s) => <li key={s._id}><Link to={`/stocktaking/${s._id}`} className="flex flex-wrap items-center justify-between gap-3 p-4 hover:bg-sunken"><div className="min-w-0"><p className="font-semibold break-words">{s.title}</p><p className="text-sm text-muted">{s.reference} · {s.categoryName || t('filter.allProducts')} · {t('operation.productCount', { count: s.itemCount })}</p><p className="text-sm text-muted">{s.createdByName} · {fmtDateTime(s.createdAt)}</p></div><StocktakingBadge status={s.status} /></Link></li>)}</ul>
        <Pagination meta={q.data.meta} onPage={(page) => f.set({ page })} /></>}
      {creating && <Create onClose={() => setCreating(false)} />}
    </>
  )
}
