import { QueryClient, useMutation, useQuery, useQueryClient, keepPreviousData } from '@tanstack/react-query'
import { useSession } from '../stores/session'
import { ApiError, get, getPage, newKey, send, toApiError } from './api'
import { searchCached } from './offline'
import type { Category, PickedProduct, Product, Settings, Supplier } from './types'

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: { staleTime: 20_000, networkMode: 'always', retry: (n, e) => n < 2 && toApiError(e).status >= 500 },
    mutations: { networkMode: 'always', retry: false },
  },
})
/** Everything a confirmed stock change can affect, and nothing else. */
export const STOCK_KEYS = ['products', 'product', 'dashboard', 'movements', 'sheet', 'report', 'notifications', 'submissions'] as const
export const refreshStock = (qc: QueryClient) => Promise.all(STOCK_KEYS.map((k) => qc.invalidateQueries({ queryKey: [k] })))

export const useSettings = () => useQuery({ queryKey: ['settings'], queryFn: () => get<Settings>('/settings'), staleTime: 300_000 }).data
export const useCategories = () => useQuery({ queryKey: ['categories'], queryFn: () => get<Category[]>('/categories'), staleTime: 120_000 })
export const useSuppliers = () => useQuery({ queryKey: ['suppliers'], queryFn: () => get<Supplier[]>('/suppliers'), staleTime: 120_000 })

export interface ProductQuery { search?: string; categoryId?: string; supplierId?: string; stockStatus?: string; status?: string; sort?: string; order?: string; page: number; limit: number }
export type ProductPage = Awaited<ReturnType<typeof getPage<Product>>> & { cachedAt?: number | null }
/** Live data when reachable; otherwise the copy saved on this device, marked with its age. */
export function useProducts(q: ProductQuery, enabled = true) {
  const user = useSession((s) => s.user)
  return useQuery<ProductPage, ApiError>({
    queryKey: ['products', q], enabled: enabled && !!user, placeholderData: keepPreviousData,
    queryFn: async ({ signal }) => { try { return await getPage<Product>('/products', { ...q }, signal) } catch (e) { const err = toApiError(e); if (err.isNetwork && user && !signal.aborted) return searchCached(user.id, q); throw err } },
  })
}
/** Products to choose from in an operation. A stock manager's list comes from its own address, which holds no stock figure. */
export function useProductChoice(search: string) {
  const user = useSession((s) => s.user); const limited = user?.role === 'STOCK_MANAGER'; const q = { search, page: 1, limit: 12 }
  return useQuery<{ items: PickedProduct[]; meta: ProductPage['meta'] }, ApiError>({
    queryKey: ['products', 'choice', limited, q], enabled: !!user, placeholderData: keepPreviousData,
    queryFn: async ({ signal }) => { try { return limited ? await getPage<PickedProduct>('/products/options', q, signal) : await getPage<Product>('/products', { ...q, sort: search ? 'name' : 'activity', order: search ? 'asc' : 'desc' }, signal) } catch (e) { const err = toApiError(e); if (err.isNetwork && user && !signal.aborted) return searchCached(user.id, q); throw err } },
  })
}
/** How many reported operations wait for a superadmin; 0 for everyone else. */
export function usePendingSubmissions() {
  const on = useSession((s) => s.status === 'user' && s.user?.role === 'SUPERADMIN')
  return useQuery({ queryKey: ['submissions', 'count'], queryFn: async ({ signal }) => (await getPage('/submissions', { status: 'PENDING', limit: 1 }, signal)).meta.total, refetchInterval: 60_000, enabled: on }).data ?? 0
}
/** Mutation whose key survives retries: the same attempt is never counted twice by the server. */
export function useIdempotent<B, R>(path: string | ((b: B) => string), onDone?: (r: R) => void, body: (b: B) => unknown = (b) => b) {
  const qc = useQueryClient()
  return useMutation<R, ApiError, { body: B; key?: string }>({
    mutationFn: ({ body: b, key }) => send<R>('post', typeof path === 'function' ? path(b) : path, body(b), key ?? newKey()),
    onSuccess: async (r) => { onDone?.(r); await refreshStock(qc) },
  })
}
export function useAction<V, R = unknown>(fn: (v: V) => Promise<R>, keys: string[], onDone?: (r: R) => void) {
  const qc = useQueryClient()
  return useMutation<R, ApiError, V>({ mutationFn: fn, onSuccess: async (r) => { onDone?.(r); await Promise.all(keys.map((k) => qc.invalidateQueries({ queryKey: [k] }))) } })
}
