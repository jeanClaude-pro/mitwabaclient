import { create } from 'zustand'
import { store } from '../lib/storage'
import type { DirectOperation, Product } from '../lib/types'

export type Theme = 'light' | 'dark' | 'system'
interface OperationRequest { product?: Product; type?: DirectOperation }
/** Chrome offers installation once, early; it is kept until the user opens Settings. */
export type InstallPrompt = Event & { prompt: () => Promise<void> }
interface UiState { installPrompt: InstallPrompt | null; theme: Theme; setTheme: (t: Theme) => void; operation: OperationRequest | null; openOperation: (r?: OperationRequest) => void; closeOperation: () => void; online: boolean }
const saved = store.get('theme')
const media = typeof matchMedia === 'function' ? matchMedia('(prefers-color-scheme: dark)') : null
const apply = (t: Theme) => document.documentElement.classList.toggle('dark', t === 'dark' || (t === 'system' && !!media?.matches))

export const useUi = create<UiState>()((set) => ({
  theme: saved === 'light' || saved === 'dark' ? saved : 'system', setTheme: (theme) => { store.set('theme', theme); apply(theme); set({ theme }) },
  installPrompt: null, operation: null, openOperation: (r = {}) => set({ operation: r }), closeOperation: () => set({ operation: null }), online: navigator.onLine,
}))
apply(useUi.getState().theme)
media?.addEventListener('change', () => apply(useUi.getState().theme))
addEventListener('online', () => useUi.setState({ online: true }))
addEventListener('offline', () => useUi.setState({ online: false }))
addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); useUi.setState({ installPrompt: e as InstallPrompt }) })
addEventListener('appinstalled', () => useUi.setState({ installPrompt: null }))
