import { Pencil, Plus } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { NameDialog } from '../components/NameDialog'
import { Badge, Button, Empty, ErrorState, IconButton, ListSkeleton, PageHeader, Segmented } from '../components/ui'
import { toApiError } from '../lib/api'
import { useFilters } from '../lib/hooks'
import { useCategories, useSuppliers } from '../lib/queries'
import type { Category, Supplier } from '../lib/types'

export default function Catalog() {
  const { t } = useTranslation(); const f = useFilters(); const kind = f.get('tab') === 'suppliers' ? 'suppliers' : 'categories'; const categories = useCategories(); const suppliers = useSuppliers(); const [editing, setEditing] = useState<Category | Supplier | 'new' | null>(null)
  const q = kind === 'categories' ? categories : suppliers; const items: (Category | Supplier)[] | undefined = q.data
  return (
    <>
      <PageHeader title={t('nav.catalog')}><Button onClick={() => setEditing('new')}><Plus />{t(kind === 'categories' ? 'catalog.newCategory' : 'catalog.newSupplier')}</Button></PageHeader><div className="mb-4"><Segmented label={t('nav.catalog')} value={kind} onChange={(v) => f.set({ tab: v })} options={[{ value: 'categories', label: t('catalog.categories') }, { value: 'suppliers', label: t('catalog.suppliers') }]} /></div>
      {q.isPending ? <ListSkeleton rows={4} /> : q.isError ? <ErrorState error={toApiError(q.error)} onRetry={() => void q.refetch()} /> : !items?.length ? <Empty title={t(kind === 'categories' ? 'catalog.noCategory' : 'catalog.noSupplier')} /> : <ul className="panel divide-y divide-line">{items.map((x) => <li key={x._id} className="flex items-center justify-between gap-3 py-2 pr-2 pl-4"><div className="min-w-0"><p className="font-semibold break-words">{x.name} {!x.active && <Badge>{t('common.inactive')}</Badge>}</p><p className="text-sm break-words text-muted">{'phone' in x ? [x.phone, x.email, x.address].filter(Boolean).join(' · ') : x.description}</p></div><IconButton label={`${t('common.edit')} ${x.name}`} onClick={() => setEditing(x)}><Pencil /></IconButton></li>)}</ul>}
      {editing && <NameDialog kind={kind} item={editing === 'new' ? undefined : editing} onClose={() => setEditing(null)} onSaved={() => setEditing(null)} />}
    </>
  )
}
