import axios from 'axios'
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { checkDeployConfig } from '../../deploy-config'
import { API_BASE, ApiError, get, imageUrl, refreshSession, toApiError } from '../lib/api'
import { useSession } from '../stores/session'

const toml = readFileSync('netlify.toml', 'utf8')
const variant = (from: string, to: string) => { const f = join(mkdtempSync(join(tmpdir(), 'mw-')), 'netlify.toml'); expect(toml).toContain(from); writeFileSync(f, toml.replaceAll(from, to)); return f }
type Reply = { status: number; data: unknown }
/** Answers at axios' transport level, so interceptors run for real. */
const serve = (handler: (url: string) => Reply) => { const calls: string[] = []; const adapter = vi.fn(async (c: { baseURL?: string; url?: string }) => { const url = `${c.baseURL}${c.url}`; calls.push(url); await new Promise((r) => setTimeout(r, 5)); const r = handler(url); const response = { ...r, statusText: '', headers: {}, config: c }; if (r.status >= 400) throw new axios.AxiosError('x', '', c as never, null, response as never); return response }); original.adapter = adapter as never; return calls }
const original = vi.hoisted(() => ({ adapter: undefined as never }))
vi.mock('axios', async (load) => { const m = await load<typeof import('axios')>(); return { ...m, default: { ...m.default, create: (c: object) => m.default.create({ ...c, adapter: ((x: never) => (original.adapter as unknown as (y: never) => unknown)(x)) as never }) } } })
const user = { id: 'u', name: 'U', email: 'u@x.cd', role: 'VIEWER', mustChangePassword: false }
afterEach(() => localStorage.clear())

describe('API address', () => {
  it('is one relative base with a single prefix', () => { expect(API_BASE).toBe('/api/v1'); expect(imageUrl('k')).toBe('/api/v1/images/k') })
  it('sends every request under /api/v1', async () => { const calls = serve(() => ({ status: 200, data: { success: true, data: 1 } })); await get('/settings/public'); expect(calls).toEqual(['/api/v1/settings/public']) })
  it('recognises an HTML page answering in place of the API', async () => { serve(() => ({ status: 200, data: '<!doctype html>' })); await expect(get('/products')).rejects.toMatchObject({ code: 'API_MISCONFIGURED' }); serve(() => ({ status: 404, data: 'Not found' })); await expect(get('/products')).rejects.toMatchObject({ code: 'API_MISCONFIGURED' }) })
})
describe('session refresh', () => {
  const ok = { status: 200, data: { success: true, data: { accessToken: 't', user } } }; const denied = { status: 401, data: { success: false, error: { code: 'UNAUTHENTICATED' } } }; const count = (c: string[], s: string) => c.filter((u) => u.endsWith(s)).length
  it('refreshes once for many simultaneous expired requests, then repeats each once', async () => { let fresh = false; const calls = serve((u) => { if (u.endsWith('/auth/refresh')) { fresh = true; return ok } return fresh ? { status: 200, data: { success: true, data: 'ok' } } : denied }); await expect(Promise.all(['/a', '/b', '/c', '/d'].map((u) => get(u)))).resolves.toEqual(['ok', 'ok', 'ok', 'ok']); expect(count(calls, '/auth/refresh')).toBe(1); expect(calls).toHaveLength(9) })
  it('never loops when requests stay refused after a refresh', async () => { const calls = serve((u) => (u.endsWith('/auth/refresh') ? ok : denied)); await expect(get('/a')).rejects.toBeInstanceOf(ApiError); expect(calls).toHaveLength(3) })
  it('signs out when the session is over, but not when the server is down', async () => {
    useSession.setState({ status: 'user', user: user as never }); serve((u) => (u.endsWith('/auth/refresh') ? { status: 503, data: '' } : denied)); await expect(get('/a')).rejects.toMatchObject({ code: 'NETWORK_ERROR' }); expect(useSession.getState().status).toBe('user')
    serve((u) => (u.endsWith('/auth/refresh') ? { status: 401, data: { error: { code: 'SESSION_EXPIRED' } } } : denied)); await expect(get('/a')).rejects.toMatchObject({ code: 'SESSION_EXPIRED' }); expect(useSession.getState()).toMatchObject({ status: 'guest', notice: 'SESSION_EXPIRED' })
  })
  it('makes no refresh call for a visitor who never signed in', async () => { const calls = serve(() => denied); await useSession.getState().boot(); expect(calls).toEqual([]); expect(useSession.getState().status).toBe('guest') })
  it('shares one rotation between callers', async () => { const calls = serve(() => ok); await Promise.all([refreshSession(), refreshSession(), refreshSession()]); expect(calls).toHaveLength(1); expect(toApiError(new Error('x')).code).toBe('INTERNAL_ERROR') })
})
describe('deployment configuration', () => {
  it('accepts the real file and changes its fingerprint with it', () => { expect(checkDeployConfig()).toMatch(/^[0-9a-f]{12}$/); expect(checkDeployConfig(variant('max-age=31536000"', 'max-age=1"'))).not.toBe(checkDeployConfig()) })
  it.each([['https://mitwabaserver.onrender.com/api/:splat', 'https://YOUR-API.onrender.com/api/:splat'], ['https://mitwabaserver.onrender.com/api/:splat', 'http://localhost:4000/api/:splat'], ['https://mitwabaserver.onrender.com/api/:splat', 'https://mitwabaserver.onrender.com/api/api/:splat'], ["connect-src 'self' https://mitwabaserver.onrender.com", "connect-src 'self'"], ["script-src 'self'", "script-src 'self' 'unsafe-inline'"], ["connect-src 'self'", 'connect-src *']])('refuses to build with %s → %s', (a, b) => { expect(() => checkDeployConfig(variant(a, b))).toThrow('Invalid netlify.toml') })
})
