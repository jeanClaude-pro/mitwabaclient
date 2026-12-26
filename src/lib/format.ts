import i18n from '../i18n'
import type { BaseUnit, ColumnType, Currency, MovementType, PackageType, ReportRow, StockStatus } from './types'

let timezone = 'Africa/Lubumbashi'
export const setTimezone = (tz: string) => { timezone = tz }
const lang = () => (i18n.language === 'en' ? 'en' : 'fr')
const locale = () => (lang() === 'fr' ? 'fr-FR' : 'en-GB')
export const fmtNumber = (n: number, digits = 0) => new Intl.NumberFormat(locale(), { maximumFractionDigits: digits }).format(n)
export const fmtSigned = (n: number) => `${n > 0 ? '+' : n < 0 ? '−' : ''}${fmtNumber(Math.abs(n))}`
export const fmtDateTime = (d: string | Date) => new Intl.DateTimeFormat(locale(), { timeZone: timezone, dateStyle: 'medium', timeStyle: 'short' }).format(new Date(d))
export const fmtDay = (d: string, o: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short', year: 'numeric' }) => new Intl.DateTimeFormat(locale(), { ...o, timeZone: 'UTC' }).format(new Date(`${d}T00:00:00Z`))
export const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date())
const plural = (n: number) => (lang() === 'fr' ? Math.abs(n) >= 2 : Math.abs(n) !== 1)
export const unitName = (u: BaseUnit, n = 2) => i18n.t(`unit.${u}.${plural(n) ? 'p' : 's'}`)
export const packageName = (p: PackageType, n = 1) => i18n.t(`pkg.${p}.${plural(n) ? 'p' : 's'}`)
export const fmtQty = (n: number, u: BaseUnit) => `${fmtNumber(n)} ${unitName(u, n)}`
/** 53 pieces at 24 per carton → "2 cartons + 5 pièces"; null when the product is not packaged. */
export function fmtPackages(stock: number, p: { packageType: PackageType | null; unitsPerPackage: number; baseUnit: BaseUnit }): string | null {
  if (!p.packageType || p.unitsPerPackage < 2) return null
  const full = Math.floor(stock / p.unitsPerPackage); const rest = stock % p.unitsPerPackage
  return [full || !rest ? `${fmtNumber(full)} ${packageName(p.packageType, full)}` : '', rest ? fmtQty(rest, p.baseUnit) : ''].filter(Boolean).join(' + ')
}
export const fmtMoney = (minor: number, c: Currency | string | null | undefined) => `${new Intl.NumberFormat(locale(), { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(minor / 100)}${c ? ` ${c}` : ''}`
/** Text to integer minor units, digit by digit. Undefined when the text is not a valid amount. */
export function parseMoney(s: string): number | null | undefined {
  const t = s.replace(/[\s\u00a0\u202f]/g, '')
  if (!t) return null
  const m = /^(\d{1,10})(?:[.,](\d{1,2}))?$/.exec(t)
  return m?.[1] ? Number(m[1]) * 100 + Number((m[2] ?? '').padEnd(2, '0')) : undefined
}
export const moneyText = (minor: number | null) => (minor === null ? '' : `${Math.trunc(minor / 100)}${minor % 100 ? `.${String(minor % 100).padStart(2, '0')}` : ''}`)
export const parseCount = (s: string): number => (/^\d{1,9}$/.test(s.trim()) ? Number(s) : s.trim() === '' ? 0 : NaN)
export const movementName = (t: MovementType) => i18n.t(`op.${t}`)
export const statusName = (s: StockStatus) => i18n.t(`stockStatus.${s}`)

export function fmtCell(type: ColumnType, v: unknown, row: ReportRow = {}): string {
  if (type === 'packages') return row.packageType ? (fmtPackages(Number(row.stock ?? 0), { packageType: row.packageType as PackageType, unitsPerPackage: Number(row.unitsPerPackage), baseUnit: row.baseUnit as BaseUnit }) ?? '') : ''
  if (v === null || v === undefined || v === '') return type === 'text' ? '' : '–'
  switch (type) {
    case 'qty': case 'int': return fmtNumber(Number(v))
    case 'decimal': return fmtNumber(Number(v), 1)
    case 'percent': return `${fmtNumber(Number(v), 1)} %`
    case 'money': return fmtMoney(Number(v), null)
    case 'datetime': return fmtDateTime(String(v))
    case 'movement': return movementName(v as MovementType)
    case 'unit': return unitName(v as BaseUnit)
    case 'status': return statusName(v as StockStatus)
    default: return String(v)
  }
}
