import { create } from 'zustand'
import { login, logout, refreshSession, setSignedOutHandler, toApiError } from '../lib/api'
import { clearUserCache } from '../lib/db'
import { isIdle, markActive } from '../lib/idle'
import { queryClient } from '../lib/queries'
import { store } from '../lib/storage'
import type { User } from '../lib/types'

interface SessionState {
  /** 'offline': the account is known on this device but the server cannot confirm it; cached data only. */
  status: 'loading' | 'guest' | 'user' | 'offline'; user: User | null; notice: string | null
  boot: () => Promise<void>; signIn: (email: string, password: string) => Promise<void>; signOut: (notice?: string) => Promise<void>; passwordChanged: () => void
}
const remember = (u: User) => store.set('user', JSON.stringify(u))
function remembered(): User | null { try { const u = JSON.parse(store.get('user') ?? 'null') as User | null; return u?.id && u.role ? u : null } catch { return null } }

export const useSession = create<SessionState>()((set, getState) => ({
  status: 'loading', user: null, notice: null,
  boot: async () => {
    // Nobody signed in on this device: skip a refresh that could only answer 401.
    if (!remembered()) { set({ status: 'guest', user: null }); return }
    // Also covers opening the app without a connection, when the server cannot refuse the old session.
    if (isIdle()) { await getState().signOut('SESSION_IDLE'); return }
    const before = remembered()
    try { const user = await refreshSession(); if (before?.id === user.id && before.role !== user.role) { queryClient.clear(); await clearUserCache(user.id).catch(() => undefined) } remember(user); set({ status: 'user', user, notice: null }) } catch (e) {
      const known = remembered(); const over = toApiError(e).endsSession
      if (!over && known) set({ status: 'offline', user: known })
      else if (over) { store.remove('user'); set({ status: 'guest', user: null, notice: toApiError(e).code }) } else if (getState().status === 'loading') set({ status: 'guest', user: null })
    }
  },
  signIn: async (email, password) => { const user = await login(email, password); markActive(); queryClient.clear(); remember(user); set({ status: 'user', user, notice: null }) },
  // The screen empties at once; telling the server and erasing the saved copy follow, even on a slow network.
  signOut: async (notice) => { const u = getState().user ?? remembered(); const told = logout(); store.remove('user'); set({ status: 'guest', user: null, notice: notice ?? null }); queryClient.clear(); if (u) await clearUserCache(u.id).catch(() => undefined); await told },
  passwordChanged: () => { const u = getState().user; if (u) { const user = { ...u, mustChangePassword: false }; remember(user); set({ user }) } },
}))
setSignedOutHandler((code) => { queryClient.clear(); store.remove('user'); useSession.setState({ status: 'guest', user: null, notice: code }) })
// Other tabs share the session cookie, so they follow: signed out together, and never left showing someone else's data.
addEventListener('storage', (e) => {
  if (e.key !== 'mitwaba.user') return
  const { user, boot } = useSession.getState(); const now = remembered()
  if (!now) { if (user) { queryClient.clear(); useSession.setState({ status: 'guest', user: null, notice: null }) } } else if (!user) void boot(); else if (user.id !== now.id) location.reload()
})
/** Reports operations for confirmation and never sees stock figures. */
export const useIsManager = () => useSession((s) => s.user?.role === 'STOCK_MANAGER')
export const useCanWrite = () => useSession((s) => s.user?.role === 'SUPERADMIN' || s.user?.role === 'STOCK_MANAGER')
export const useIsAdmin = () => useSession((s) => s.user?.role === 'SUPERADMIN')
