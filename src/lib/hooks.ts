import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useSession } from '../stores/session'
import { userDb } from './db'

export function useDebounced<T>(value: T, ms = 300): T { const [v, setV] = useState(value); useEffect(() => { const id = setTimeout(() => setV(value), ms); return () => clearTimeout(id) }, [value, ms]); return v }
/** Filters live in the URL: links from the dashboard, the back button and shared links all work. */
export function useFilters() {
  const [params, setParams] = useSearchParams()
  const get = (k: string) => params.get(k) ?? ''
  const set = (patch: Record<string, string | number | null | undefined>) => setParams((prev) => { const n = new URLSearchParams(prev); if (!('page' in patch)) n.delete('page'); for (const [k, v] of Object.entries(patch)) { if (v === '' || v === null || v === undefined) n.delete(k); else n.set(k, String(v)) } return n }, { replace: true })
  return { get, set, page: Math.max(1, Number(params.get('page')) || 1) }
}
export function useQueue() { const user = useSession((s) => s.user); return useLiveQuery(async () => (user ? (await userDb(user.id).queue.orderBy('createdAt').reverse().toArray()) : []), [user?.id]) ?? [] }
