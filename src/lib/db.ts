import Dexie, { type EntityTable } from 'dexie'
import type { OperationBody, OperationResult, Product } from './types'

export interface QueuedOperation {
  /** Also the idempotency key sent to the server, so any number of retries counts once. */
  key: string; body: OperationBody; label: string; createdAt: number; status: 'PENDING' | 'REJECTED' | 'CONFIRMED'; errorCode: string | null; errorDetails: Record<string, unknown> | null; attempts: number; result: OperationResult | null
}
export type CachedProduct = Product & { searchText: string }
type LocalDb = Dexie & { products: EntityTable<CachedProduct, 'id'>; queue: EntityTable<QueuedOperation, 'key'>; meta: EntityTable<{ key: string; value: number }, 'key'> }

/** One database per account: a second user of the same phone can neither see nor send the first one's operations. */
let current: { userId: string; db: LocalDb } | null = null
export function userDb(userId: string): LocalDb {
  if (current?.userId === userId) return current.db
  current?.db.close()
  const db = new Dexie(`mitwaba-${userId}`) as LocalDb
  db.version(1).stores({ products: 'id, searchText', queue: 'key, status, createdAt', meta: 'key' })
  current = { userId, db }
  return db
}
/** On sign-out: cached inventory goes; operations that were never confirmed stay with their owner until they sign in again. */
export async function clearUserCache(userId: string): Promise<void> {
  const db = userDb(userId)
  await db.queue.where('status').equals('CONFIRMED').delete()
  // Emptied rather than deleted: deletion waits for every open tab, clearing takes effect at once.
  await Promise.all([db.products.clear(), db.meta.clear()])
}
export const normalize = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim()
