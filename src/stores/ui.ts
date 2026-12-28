import { create } from 'zustand'
import { store } from '../lib/storage'
import type { DirectOperation, PickedProduct } from '../lib/types'

export type Theme = 'light' | 'dark' | 'system'
interface OperationRequest { product?: PickedProduct; type?: DirectOperation }
/** Chrome's offer is kept for our own buttons. Each offer can be shown once; Chrome sends a new one later if dismissed. */
export type InstallPrompt = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }> }
interface UiState { installPrompt: InstallPrompt | null; installed: boolean; install: () => Promise<void>; theme: Theme; setTheme: (t: Theme) => void; operation: OperationRequest | null; openOperation: (r?: OperationRequest) => void; closeOperation: () => void; online: boolean }
const saved = store.get('theme')
const media = typeof matchMedia === 'function' ? matchMedia('(prefers-color-scheme: dark)') : null
const standalone = typeof matchMedia === 'function' ? matchMedia('(display-mode: standalone)') : null
const apply = (t: Theme) => document.documentElement.classList.toggle('dark', t === 'dark' || (t === 'system' && !!media?.matches))

export const useUi = create<UiState>()((set, get) => ({
  theme: saved === 'light' || saved === 'dark' ? saved : 'system', setTheme: (theme) => { store.set('theme', theme); apply(theme); set({ theme }) },
  installPrompt: null, installed: !!standalone?.matches || (navigator as { standalone?: boolean }).standalone === true,
  install: async () => { const p = get().installPrompt; if (!p) return; set({ installPrompt: null }); await p.prompt(); await p.userChoice },
  operation: null, openOperation: (r = {}) => set({ operation: r }), closeOperation: () => set({ operation: null }), online: navigator.onLine,
}))
apply(useUi.getState().theme)
media?.addEventListener('change', () => apply(useUi.getState().theme))
addEventListener('online', () => useUi.setState({ online: true }))
addEventListener('offline', () => useUi.setState({ online: false }))
addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); useUi.setState({ installPrompt: e as InstallPrompt }) })
addEventListener('appinstalled', () => useUi.setState({ installPrompt: null, installed: true }))
