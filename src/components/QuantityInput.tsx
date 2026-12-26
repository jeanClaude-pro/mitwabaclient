import { useTranslation } from 'react-i18next'
import { fmtQty, packageName, parseCount, unitName } from '../lib/format'
import type { Product } from '../lib/types'
import { Field, Input } from './ui'

export interface Quantity { packages: string; pieces: string }
type P = Pick<Product, 'packageType' | 'unitsPerPackage' | 'baseUnit'>
/** Two fields for packaged goods, one otherwise; shows the conversion as it is typed. */
export function QuantityInput({ product: p, value, onChange, autoFocus, error }: { product: P; value: Quantity; onChange: (q: Quantity) => void; autoFocus?: boolean; error?: string }) {
  const { t } = useTranslation(); const packs = parseCount(value.packages); const pieces = parseCount(value.pieces); const total = packs * p.unitsPerPackage + pieces; const bad = Number.isNaN(total)
  const label = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)
  return (
    <div>
      <div className={p.packageType ? 'grid grid-cols-2 gap-3' : ''}>
        {p.packageType && <Field label={label(packageName(p.packageType, 2))} hint={t('operation.perPackage', { quantity: fmtQty(p.unitsPerPackage, p.baseUnit) })}>{(a) => <Input {...a} inputMode="numeric" autoComplete="off" autoFocus={autoFocus} value={value.packages} onChange={(e) => onChange({ ...value, packages: e.target.value })} placeholder="0" className="num text-xl font-semibold" />}</Field>}
        <Field label={label(unitName(p.baseUnit, 2))}>{(a) => <Input {...a} inputMode="numeric" autoComplete="off" autoFocus={autoFocus && !p.packageType} value={value.pieces} onChange={(e) => onChange({ ...value, pieces: e.target.value })} placeholder="0" className="num text-xl font-semibold" />}</Field>
      </div>
      {bad ? <p role="alert" className="mt-1 text-sm text-danger">{t('issues.INVALID_NUMBER')}</p> : error ? <p role="alert" className="mt-1 text-sm text-danger">{error}</p> : p.packageType && packs > 0 && <p className="num mt-1 text-sm text-muted">= {fmtQty(total, p.baseUnit)}</p>}
    </div>
  )
}
