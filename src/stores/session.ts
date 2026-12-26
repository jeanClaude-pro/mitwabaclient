import { create } from 'zustand'
import { login, logout, refreshSession, setSignedOutHandler, toApiError } from '../lib/api'
import { clearUserCache } from '../lib/db'
import { queryClient } from '../lib/queries'
import { store } from '../lib/storage'
import type { User } from '../lib/types'

interface SessionState {
  /** 'offline': the account is known on this device but the server cannot confirm it; cached data only. */
  status: 'loading' | 'guest' | 'user' | 'offline'; user: User | null; notice: string | null
  boot: () => Promise<void>; signIn: (email: string, password: string) => Promise<void>; signOut: () => Promise<void>; passwordChanged: () => void
}
const remember = (u: User) => store.set('user', JSON.stringify(u))
function remembered(): User | null { try { const u = JSON.parse(store.get('user') ?? 'null') as User | null; return u?.id && u.role ? u : null } catch { return null } }

export const useSession = create<SessionState>()((set, getState) => ({
  status: 'loading', user: null, notice: null,
  boot: async () => {
    // Nobody signed in on this device: skip a refresh that could only answer 401.
    if (!remembered()) { set({ status: 'guest', user: null }); return }
    try { const user = await refreshSession(); remember(user); set({ status: 'user', user, notice: null }) } catch (e) {
      const known = remembered(); const over = toApiError(e).endsSession
      if (!over && known) set({ status: 'offline', user: known })
      else if (over) { store.remove('user'); set({ status: 'guest', user: null, notice: toApiError(e).code }) } else if (getState().status === 'loading') set({ status: 'guest', user: null })
    }
  },
  signIn: async (email, password) => { const user = await login(email, password); queryClient.clear(); remember(user); set({ status: 'user', user, notice: null }) },
  signOut: async () => { const u = getState().user; await logout(); queryClient.clear(); store.remove('user'); if (u) await clearUserCache(u.id).catch(() => undefined); set({ status: 'guest', user: null, notice: null }) },
  passwordChanged: () => { const u = getState().user; if (u) { const user = { ...u, mustChangePassword: false }; remember(user); set({ user }) } },
}))
setSignedOutHandler((code) => { queryClient.clear(); store.remove('user'); useSession.setState({ status: 'guest', user: null, notice: code }) })
export const useCanWrite = () => useSession((s) => s.user?.role === 'SUPERADMIN' || s.user?.role === 'STOCK_MANAGER')
export const useIsAdmin = () => useSession((s) => s.user?.role === 'SUPERADMIN')
