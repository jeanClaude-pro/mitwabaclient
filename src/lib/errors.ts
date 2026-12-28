import { useCallback } from 'react'
import { useTranslation } from 'react-i18next'
import type { ApiError } from './api'
import { fmtDateTime, fmtQty } from './format'
import type { BaseUnit } from './types'

/** Turns a structured server error into a sentence that says what happened and, when known, the figures behind it. */
export function useErrorText() {
  const { t, i18n } = useTranslation()
  return useCallback((e: ApiError): string => {
    const key = `errors.${e.code}`
    const base = i18n.exists(key) ? t(key as 'errors.INTERNAL_ERROR') : t('errors.INTERNAL_ERROR')
    if (e.code === 'INSUFFICIENT_STOCK' && Array.isArray(e.details.lines)) return `${base} ${(e.details.lines as { productName: string; currentStock: number; requested: number; baseUnit: BaseUnit }[]).map((l) => t('errors.stockLine', { name: l.productName, available: fmtQty(l.currentStock, l.baseUnit), requested: fmtQty(l.requested, l.baseUnit) })).join(' ')}`
    if (e.code === 'DUPLICATE_VALUE' && typeof e.details.field === 'string' && i18n.exists(`field.${e.details.field}`)) return t('errors.duplicateField', { field: t(`field.${e.details.field}` as 'field.sku') })
    if (e.code === 'ACCOUNT_LOCKED' && typeof e.details.until === 'string') return `${base} ${t('errors.lockedUntil', { time: fmtDateTime(e.details.until) })}`
    if (e.code === 'RATE_LIMITED' && typeof e.details.retryAfter === 'number') return `${base} ${t('errors.retryIn', { count: Math.ceil(e.details.retryAfter / 60) })}`
    if (e.code === 'VALIDATION_ERROR' && e.issues[0]) { const i = e.issues[0]; const k = [i.code, i.message].map((c) => `issues.${c}`).find((c) => i18n.exists(c)); if (k) return t(k as 'issues.REQUIRED') }
    return base
  }, [t, i18n])
}
