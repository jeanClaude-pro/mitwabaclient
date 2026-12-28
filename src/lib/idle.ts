import { store } from './storage'

/** Same value as the server's IDLE_MINUTES, which is the one that counts: it refuses the session by itself. */
export const IDLE_MS = 5 * 60_000
/** How long before signing out the person is warned. */
export const WARN_MS = 60_000
/** Activity is reported to the server at most this often. */
export const REPORT_MS = 30_000

// Shared by the tabs of this browser, so working in one keeps the others open. Memory covers blocked storage.
let here = 0
export const markActive = () => { here = Date.now(); store.set('active', String(here)) }
export const idleFor = () => Date.now() - Math.max(here, Number(store.get('active')) || 0)
export const isIdle = () => idleFor() >= IDLE_MS
