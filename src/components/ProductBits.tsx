import { Package } from 'lucide-react'
import { clsx } from 'clsx'
import { imageUrl } from '../lib/api'
import { fmtNumber, fmtPackages, unitName } from '../lib/format'
import type { Product } from '../lib/types'

export function ProductImage({ imageKey, name, className = 'size-12' }: { imageKey: string | null; name: string; className?: string }) {
  return imageKey ? <img src={imageUrl(imageKey)} alt={name} loading="lazy" className={clsx('shrink-0 rounded-lg bg-sunken object-cover', className)} /> : <span aria-hidden className={clsx('flex shrink-0 items-center justify-center rounded-lg bg-sunken text-muted', className)}><Package className="size-1/2" strokeWidth={1.5} /></span>
}
export function StockFigure({ product: p, large }: { product: Pick<Product, 'currentStock' | 'baseUnit' | 'packageType' | 'unitsPerPackage' | 'stockStatus'>; large?: boolean }) {
  const packed = fmtPackages(p.currentStock, p)
  return <div className={large ? '' : 'shrink-0 text-right'}><p className={clsx('num leading-tight font-bold', large ? 'text-4xl' : 'text-lg', p.stockStatus === 'OUT' ? 'text-danger' : p.stockStatus === 'LOW' && 'text-warn')}>{fmtNumber(p.currentStock)} <span className={clsx('font-medium text-muted', large ? 'text-lg' : 'text-[13px]')}>{unitName(p.baseUnit, p.currentStock)}</span></p>{packed && <p className={clsx('num text-muted', large ? 'mt-1' : 'text-[13px]')}>{packed}</p>}</div>
}
