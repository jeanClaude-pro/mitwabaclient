import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import en from '../i18n/en'
import fr from '../i18n/fr'
import i18n from '../i18n'
import * as api from '../lib/api'
import { clearUserCache, userDb } from '../lib/db'
import { fmtPackages, fmtQty, moneyText, parseCount, parseMoney } from '../lib/format'
import { cacheProducts, enqueue, retryOperation, syncQueue } from '../lib/offline'
import type { OperationBody } from '../lib/types'

const body: OperationBody = { type: 'SALE', lines: [{ productId: 'a'.repeat(24), packages: 0, pieces: 3 }] }
const flat = (o: object, p = ''): [string, string][] => Object.entries(o).flatMap(([k, v]) => (typeof v === 'string' ? [[`${p}${k}`, v] as [string, string]] : flat(v as object, `${p}${k}.`)))

describe('formatting', () => {
  afterEach(() => i18n.changeLanguage('fr'))
  it('breaks stock into packages', () => { const p = { packageType: 'CARTON', unitsPerPackage: 24, baseUnit: 'PIECE' } as const; expect(fmtPackages(53, p)).toBe('2 cartons + 5 pièces'); expect(fmtPackages(48, p)).toBe('2 cartons'); expect(fmtPackages(5, p)).toBe('5 pièces'); expect(fmtPackages(0, p)).toBe('0 carton'); expect(fmtPackages(5, { ...p, packageType: null })).toBeNull() })
  it('uses each language’s plural rule', async () => { expect(fmtQty(0, 'PIECE')).toBe('0 pièce'); await i18n.changeLanguage('en'); expect(fmtQty(0, 'PIECE')).toBe('0 pieces'); expect(fmtQty(1, 'PIECE')).toBe('1 piece') })
  it('parses amounts exactly and rejects nonsense', () => { expect(parseMoney('0,29')).toBe(29); expect(parseMoney('1 250.5')).toBe(125050); expect(parseMoney('')).toBeNull(); expect(parseMoney('1,234')).toBeUndefined(); expect(parseMoney('-1')).toBeUndefined(); expect(moneyText(125005)).toBe('1250.05'); expect(parseCount('1.5')).toBeNaN(); expect(parseCount('')).toBe(0) })
})
describe('dictionaries', () => {
  it('have the same keys and placeholders', () => { const f = flat(fr); const e = new Map(flat(en)); expect(e.size).toBe(f.length); for (const [k, v] of f) { const vars = (s = '') => [...s.matchAll(/\{\{(\w+)\}\}/g)].map((m) => m[1]).sort(); expect(vars(e.get(k)), k).toEqual(vars(v)); expect(e.get(k), k).toBeTruthy() } })
})
describe('offline queue', () => {
  beforeEach(async () => { await userDb('u1').queue.clear(); await userDb('u2').queue.clear() })
  it('sends oldest first with the original key, and stops when the network fails', async () => {
    await enqueue('u1', 'k1', body, 'A'); await new Promise((r) => setTimeout(r, 3)); await enqueue('u1', 'k2', body, 'B')
    const send = vi.spyOn(api, 'send').mockResolvedValueOnce({ reference: 'VTE-1' }).mockRejectedValueOnce(new api.ApiError('NETWORK_ERROR', 0, null))
    expect(await syncQueue('u1', 'SUPERADMIN')).toBe(1); expect(send.mock.calls.map((c) => c[3])).toEqual(['k1', 'k2'])
    expect(await userDb('u1').queue.get('k1')).toMatchObject({ status: 'CONFIRMED' }); expect(await userDb('u1').queue.get('k2')).toMatchObject({ status: 'PENDING' })
  })
  it('sends a stock manager’s operations for confirmation, without amounts', async () => {
    const line = { productId: 'a'.repeat(24), packages: 0, pieces: 3 }; await enqueue('u1', 'k9', { type: 'SALE', lines: [{ ...line, unitAmountMinor: 500 }] }, 'A'); const send = vi.spyOn(api, 'send').mockResolvedValueOnce({ reference: 'SOU-1' })
    expect(await syncQueue('u1', 'STOCK_MANAGER')).toBe(1); expect(send).toHaveBeenLastCalledWith('post', '/submissions', { type: 'SALE', lines: [line] }, 'k9')
  })
  it('saves on a stock manager’s device only the list without stock figures', async () => {
    const page = vi.spyOn(api, 'getPage').mockResolvedValue({ items: [{ id: 'p', name: 'Savon', sku: 'S1', barcode: null }], meta: { page: 1, limit: 100, total: 1, pages: 1 } })
    await cacheProducts('u1', 'STOCK_MANAGER'); expect(page.mock.calls.map((c) => c[0])).toEqual(['/products/options']); expect(await userDb('u1').products.count()).toBe(1); page.mockRestore()
  })
  it('keeps a refused operation for review, never resends it alone, and retries on request', async () => {
    await enqueue('u1', 'k3', body, 'A'); const send = vi.spyOn(api, 'send').mockRejectedValueOnce(new api.ApiError('INSUFFICIENT_STOCK', 409, { lines: [] }))
    await syncQueue('u1', 'SUPERADMIN'); await syncQueue('u1', 'SUPERADMIN'); expect(send).toHaveBeenCalledTimes(1); const o = await userDb('u1').queue.get('k3'); expect(o).toMatchObject({ status: 'REJECTED', errorCode: 'INSUFFICIENT_STOCK' })
    send.mockResolvedValueOnce({ reference: 'VTE-2' }); if (o) await retryOperation('u1', 'SUPERADMIN', o); expect(send.mock.calls[1]?.[3]).toBe('k3'); expect(await userDb('u1').queue.get('k3')).toMatchObject({ status: 'CONFIRMED' })
  })
  it('leaves operations pending on expired sessions, rate limits and server errors', async () => { for (const s of [401, 429, 500]) { await enqueue('u1', `s${s}`, body, 'A'); vi.spyOn(api, 'send').mockRejectedValueOnce(new api.ApiError('X', s, null)); await syncQueue('u1', 'SUPERADMIN'); expect((await userDb('u1').queue.get(`s${s}`))?.status, String(s)).toBe('PENDING'); await userDb('u1').queue.clear() } })
  it('flags operations older than the 30-day window', async () => { await enqueue('u1', 'old', body, 'A'); await userDb('u1').queue.update('old', { createdAt: Date.now() - 31 * 86_400_000 }); const send = vi.spyOn(api, 'send'); await syncQueue('u1', 'SUPERADMIN'); expect(send).not.toHaveBeenCalled(); expect(await userDb('u1').queue.get('old')).toMatchObject({ status: 'REJECTED', errorCode: 'OFFLINE_EXPIRED' }) })
  it('isolates accounts and keeps unconfirmed operations at sign-out', async () => { await enqueue('u1', 'mine', body, 'A'); expect(await userDb('u2').queue.count()).toBe(0); await clearUserCache('u1'); expect(await userDb('u1').queue.count()).toBe(1); await userDb('u1').queue.clear(); await clearUserCache('u1'); expect(await userDb('u1').products.count()).toBe(0) })
})
