import { ApiError, getPage, send, toApiError } from './api'
import { normalize, userDb, type QueuedOperation } from './db'
import type { OperationBody, PickedProduct, Product, Role } from './types'

const DAY = 86_400_000
export const OFFLINE_WINDOW_DAYS = 30
const MAX_CACHED = 3000

/** A stock manager reports operations for confirmation; a superadmin records them directly. The server enforces both. */
export function operationRequest(role: Role, body: OperationBody): { path: string; body: OperationBody } {
  return role === 'STOCK_MANAGER' ? { path: '/submissions', body: { ...body, lines: body.lines.map(({ productId, packages, pieces }) => ({ productId, packages, pieces })) } } : { path: '/stock/operations', body }
}

export async function cacheProducts(userId: string, role: Role): Promise<void> {
  const all: PickedProduct[] = []
  for (let page = 1; all.length < MAX_CACHED; page++) { const r = await getPage<PickedProduct>(role === 'STOCK_MANAGER' ? '/products/options' : '/products', { page, limit: 100 }); all.push(...r.items); if (page >= r.meta.pages) break }
  const db = userDb(userId)
  await db.transaction('rw', db.products, db.meta, async () => { await db.products.clear(); await db.products.bulkPut(all.map((p) => ({ ...p, searchText: normalize(`${p.name} ${p.sku} ${p.barcode ?? ''}`) }))); await db.meta.put({ key: 'productsAt', value: Date.now() }) })
}
export interface LocalQuery { search?: string; categoryId?: string; stockStatus?: string; page: number; limit: number }
export async function searchCached(userId: string, q: LocalQuery) {
  const db = userDb(userId); const words = normalize(q.search ?? '').split(/\s+/).filter(Boolean)
  const rows = await db.products.orderBy('searchText').filter((p) => words.every((w) => p.searchText.includes(w)) && (!q.categoryId || p.category?.id === q.categoryId) && (!q.stockStatus || p.stockStatus === q.stockStatus)).toArray()
  return { items: rows.slice((q.page - 1) * q.limit, q.page * q.limit) as Product[], meta: { page: q.page, limit: q.limit, total: rows.length, pages: Math.max(1, Math.ceil(rows.length / q.limit)) }, cachedAt: (await db.meta.get('productsAt'))?.value ?? null }
}

export async function enqueue(userId: string, key: string, body: OperationBody, label: string): Promise<void> {
  await userDb(userId).queue.put({ key, body, label, createdAt: Date.now(), status: 'PENDING', errorCode: null, errorDetails: null, attempts: 0, result: null })
}
/** Refusals that retrying cannot turn into a success on their own; anything else stays pending. */
const isFinal = (e: ApiError) => !e.isNetwork && e.status >= 400 && e.status < 500 && ![401, 408, 429].includes(e.status)

let running: Promise<number> | null = null
/** Sends pending operations oldest first, one tab at a time. A refused one is kept for review and never forced through. */
export function syncQueue(userId: string, role: Role): Promise<number> {
  running ??= (async () => {
    const work = async () => {
      const db = userDb(userId); let confirmed = 0
      await db.queue.where('status').equals('CONFIRMED').and((o) => o.createdAt < Date.now() - 7 * DAY).delete()
      for (const o of await db.queue.where('status').equals('PENDING').sortBy('createdAt')) {
        if (Date.now() - o.createdAt > OFFLINE_WINDOW_DAYS * DAY) { await db.queue.update(o.key, { status: 'REJECTED', errorCode: 'OFFLINE_EXPIRED' }); continue }
        try {
          const request = operationRequest(role, o.body); const result = await send<{ reference: string }>('post', request.path, request.body, o.key)
          await db.queue.update(o.key, { status: 'CONFIRMED', result, errorCode: null, errorDetails: null, attempts: o.attempts + 1 }); confirmed++
        } catch (x) {
          const e = toApiError(x)
          await db.queue.update(o.key, { attempts: o.attempts + 1, errorCode: e.code, errorDetails: e.details, status: isFinal(e) ? 'REJECTED' : 'PENDING' })
          if (!isFinal(e)) break
        }
      }
      return confirmed
    }
    return 'locks' in navigator ? await navigator.locks.request(`mitwaba-sync-${userId}`, work) : await work()
  })().finally(() => { running = null })
  return running
}
export const retryOperation = async (userId: string, role: Role, o: QueuedOperation) => { await userDb(userId).queue.update(o.key, { status: 'PENDING', errorCode: null, errorDetails: null }); return syncQueue(userId, role) }
export const discardOperation = (userId: string, key: string) => userDb(userId).queue.delete(key)
