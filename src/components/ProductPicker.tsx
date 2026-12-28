import { ScanLine, Search } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { get, toApiError, type ApiError } from '../lib/api'
import { userDb } from '../lib/db'
import { useDebounced } from '../lib/hooks'
import { useProductChoice } from '../lib/queries'
import type { PickedProduct } from '../lib/types'
import { useIsManager, useSession } from '../stores/session'
import { ProductImage, StockFigure } from './ProductBits'
import { Scanner } from './Scanner'
import { Button, ErrorNote, IconButton, Input, Skeleton } from './ui'

export function ProductPicker({ onPick, exclude = [] }: { onPick: (p: PickedProduct) => void; exclude?: string[] }) {
  const { t } = useTranslation(); const user = useSession((s) => s.user); const manager = useIsManager(); const [search, setSearch] = useState(''); const [scanning, setScanning] = useState(false); const [error, setError] = useState<ApiError | null>(null)
  const q = useProductChoice(useDebounced(search, 250))
  const items = q.data?.items.filter((p) => !exclude.includes(p.id)) ?? []
  const scanned = async (code: string) => {
    setScanning(false); setError(null)
    try { onPick(await get<PickedProduct>(manager ? '/products/options/lookup' : '/products/lookup', { code })) } catch (e) {
      const err = toApiError(e); const local = err.isNetwork && user ? await userDb(user.id).products.filter((p) => p.barcode === code || p.sku === code.toUpperCase()).first() : undefined
      if (local) onPick(local); else { setError(err); setSearch(code) }
    }
  }
  return (
    <div className="space-y-3">
      <div className="flex gap-2"><div className="relative flex-1"><Search aria-hidden className="absolute top-3 left-3 size-5 text-muted" /><Input type="search" autoFocus value={search} onChange={(e) => setSearch(e.target.value)} placeholder={t('products.searchPlaceholder')} aria-label={t('products.searchPlaceholder')} className="pl-10" /></div><IconButton label={t('scan.title')} className="border border-line" onClick={() => setScanning(true)}><ScanLine /></IconButton></div>
      <ErrorNote error={error ?? q.error} />
      {q.isPending ? <div className="space-y-3 py-2">{[1, 2, 3].map((i) => <Skeleton key={i} className="h-12" />)}</div> : items.length === 0 ? <p className="py-8 text-center text-muted">{t('products.noMatch')}</p> :
        <ul className="-mx-2">{items.map((p) => <li key={p.id}><button type="button" onClick={() => onPick(p)} className="flex w-full items-center gap-3 rounded-lg p-2 text-left hover:bg-sunken"><ProductImage imageKey={p.imageKey} name="" className="size-11" /><span className="min-w-0 flex-1"><span className="block truncate font-semibold">{p.name}</span><span className="block text-[13px] text-muted">{p.sku}</span></span>{!manager && p.currentStock !== undefined && p.stockStatus && <StockFigure product={{ ...p, currentStock: p.currentStock, stockStatus: p.stockStatus }} />}</button></li>)}</ul>}
      {(q.data?.meta.total ?? 0) > 12 && <p className="text-center text-sm text-muted">{t('products.refine')}</p>}
      {scanning && <Scanner onCode={(c) => void scanned(c)} onClose={() => setScanning(false)} />}
      {search && <Button variant="ghost" className="w-full" onClick={() => setSearch('')}>{t('common.clear')}</Button>}
    </div>
  )
}
