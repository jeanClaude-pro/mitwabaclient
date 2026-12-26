import axios, { AxiosError, type AxiosRequestConfig, type InternalAxiosRequestConfig } from 'axios'
import type { PageMeta, User } from './types'

export interface Issue { path: string; code: string; message: string }
export class ApiError extends Error {
  readonly code: string; readonly status: number; readonly details: Record<string, unknown>
  constructor(code: string, status: number, details: unknown) { super(code); this.code = code; this.status = status; this.details = typeof details === 'object' && details ? (details as Record<string, unknown>) : {} }
  get issues(): Issue[] { return Array.isArray(this.details.issues) ? (this.details.issues as Issue[]) : [] }
  /** The server ended the session. Anything else (network, 429, 5xx) is temporary and must not sign the user out. */
  get endsSession() { return this.status === 401 || this.status === 403 }
  /** No confirmed answer from the server: the request may or may not have been processed. */
  get isNetwork() { return this.code === 'NETWORK_ERROR' }
}
export const toApiError = (e: unknown): ApiError => {
  if (e instanceof ApiError) return e
  if (e instanceof AxiosError) {
    const d = e.response?.data as { error?: { code?: string; details?: unknown } } | undefined
    if (!e.response) return new ApiError('NETWORK_ERROR', 0, null)
    if (d?.error?.code) return new ApiError(d.error.code, e.response.status, d.error.details)
    // A proxy answering for an unreachable API (502/503/504) says nothing about whether the request was handled.
    if (e.response.status >= 502) return new ApiError('NETWORK_ERROR', e.response.status, null)
    // Every answer of our API has an error code; a 404 without one came from something else at that address.
    return new ApiError(e.response.status === 404 ? 'API_MISCONFIGURED' : 'INTERNAL_ERROR', e.response.status, null)
  }
  return new ApiError('INTERNAL_ERROR', 0, null)
}

/**
 * The one definition of the API address. It is relative on purpose: Vite forwards it locally and Netlify in production
 * (netlify.toml), so no build can contain localhost, another domain or a doubled /api. Endpoints are written without it.
 */
export const API_BASE = '/api/v1'
export const imageUrl = (key: string) => `${API_BASE}/images/${key}`
const http = axios.create({ baseURL: API_BASE, withCredentials: true, timeout: 30_000, headers: { 'X-Mitwaba-Client': 'web' } })

// The access token lives in memory only; the refresh token is an HttpOnly cookie that scripts cannot read.
let accessToken: string | null = null
let onSignedOut: (code: string) => void = () => {}
export const setSignedOutHandler = (fn: typeof onSignedOut) => { onSignedOut = fn }
/** A wrong proxy rule answers with the site's own HTML page and status 200. Say so instead of failing later. */
function unwrap<T>(body: unknown): T { if (typeof body === 'object' && body !== null && 'success' in body) return body as T; throw new ApiError('API_MISCONFIGURED', 0, null) }
interface AuthPayload { accessToken: string; user: User }
const accept = (p: AuthPayload) => { accessToken = p.accessToken; return p.user }

let refreshing: Promise<User> | null = null
/** One rotation at a time, across tabs too, so tabs do not invalidate each other's token. */
export function refreshSession(): Promise<User> {
  refreshing ??= (async () => {
    const call = async () => { try { return accept(unwrap<{ data: AuthPayload }>((await http.post('/auth/refresh')).data).data) } catch (e) { throw toApiError(e) } }
    return 'locks' in navigator ? await navigator.locks.request('mitwaba-refresh', call) : await call()
  })().finally(() => { refreshing = null })
  return refreshing
}
export const login = async (email: string, password: string) => { try { return accept(unwrap<{ data: AuthPayload }>((await http.post('/auth/login', { email, password })).data).data) } catch (e) { throw toApiError(e) } }
export const logout = async () => { accessToken = null; await http.post('/auth/logout').catch(() => undefined) }

http.interceptors.request.use((c) => { if (accessToken) c.headers.set('Authorization', `Bearer ${accessToken}`); return c })
http.interceptors.response.use(undefined, async (e: AxiosError) => {
  const cfg = e.config as (InternalAxiosRequestConfig & { retried?: boolean }) | undefined
  if (e.response?.status !== 401 || !cfg || cfg.retried || /\/auth\/(login|register|refresh|logout)$/.test(cfg.url ?? '')) throw e
  try { await refreshSession() } catch (r) { const err = toApiError(r); if (err.endsSession) { accessToken = null; onSignedOut(err.code) } throw err }
  return http.request({ ...cfg, retried: true } as AxiosRequestConfig)
})

type Params = Record<string, string | number | boolean | null | undefined>
const tidy = (p?: Params) => p && Object.fromEntries(Object.entries(p).filter(([, v]) => v !== undefined && v !== '' && v !== null))
async function request<T>(c: AxiosRequestConfig): Promise<{ data: T; meta: Record<string, unknown> }> { try { return unwrap((await http.request(c)).data) } catch (e) { throw toApiError(e) } }

export const get = async <T,>(url: string, params?: Params, signal?: AbortSignal) => (await request<T>({ url, params: tidy(params), signal })).data
export const getPage = async <T,>(url: string, params?: Params, signal?: AbortSignal) => { const r = await request<T[]>({ url, params: tidy(params), signal }); return { items: r.data, meta: r.meta as unknown as PageMeta } }
export const getCursor = async <T,>(url: string, params?: Params, signal?: AbortSignal) => { const r = await request<T[]>({ url, params: tidy(params), signal }); return { items: r.data, nextCursor: (r.meta.nextCursor as string | null) ?? null } }
export const send = async <T,>(method: 'post' | 'patch' | 'put' | 'delete', url: string, data?: unknown, idempotencyKey?: string) => (await request<T>({ method, url, data, headers: idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : {} })).data
export const upload = async <T,>(method: 'post' | 'put', url: string, file: Blob, params?: Params) => (await request<T>({ method, url, data: file, params: tidy(params), headers: { 'Content-Type': file.type || 'application/octet-stream' }, timeout: 120_000 })).data

export async function download(url: string, params: Params, fallbackName: string) {
  try {
    const r = await http.get<Blob>(url, { params: tidy(params), responseType: 'blob', timeout: 180_000 })
    const name = /filename="([^"]+)"/.exec(String(r.headers['content-disposition'] ?? ''))?.[1] ?? fallbackName
    const a = document.createElement('a'); a.href = URL.createObjectURL(r.data); a.download = name; a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 10_000)
  } catch (e) {
    if (e instanceof AxiosError && e.response?.data instanceof Blob) { try { e.response.data = JSON.parse(await e.response.data.text()) } catch { /* not JSON */ } }
    throw toApiError(e)
  }
}
export const newKey = () => crypto.randomUUID()
