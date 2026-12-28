import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { send } from '../lib/api'
import { idleFor, IDLE_MS, isIdle, markActive, REPORT_MS, WARN_MS } from '../lib/idle'
import { useSession } from '../stores/session'
import { Button, Dialog } from './ui'

const EVENTS = ['pointerdown', 'pointermove', 'keydown', 'wheel', 'touchmove'] as const

/** Signs out after five minutes without a touch, click, key or scroll. Background refreshes do not count. */
export function IdleGuard() { return useSession((s) => !!s.user) ? <Watch /> : null }

function Watch() {
  const { t } = useTranslation(); const signOut = useSession((s) => s.signOut); const [left, setLeft] = useState<number | null>(null)
  useEffect(() => {
    let marked = 0; let reported = 0; let pending: ReturnType<typeof setTimeout> | undefined
    const report = () => { pending = undefined; reported = Date.now(); if (useSession.getState().status === 'user') void send('post', '/auth/activity').catch(() => undefined) }
    const check = () => { if (isIdle()) { void signOut('SESSION_IDLE'); return false } const rest = IDLE_MS - idleFor(); setLeft(rest <= WARN_MS ? Math.ceil(rest / 1000) : null); return true }
    // The first movement after a computer wakes up must find the session over, not extend it: check before marking.
    const touch = () => { if (Date.now() - marked < 1000 || !check()) return; marked = Date.now(); markActive(); setLeft(null); pending ??= setTimeout(report, Math.max(0, reported + REPORT_MS - Date.now())) }
    const id = setInterval(check, 1000); EVENTS.forEach((e) => addEventListener(e, touch, { passive: true, capture: true })); document.addEventListener('visibilitychange', check)
    return () => { clearInterval(id); clearTimeout(pending); EVENTS.forEach((e) => removeEventListener(e, touch, { capture: true })); document.removeEventListener('visibilitychange', check) }
  }, [signOut])
  if (left === null) return null
  const stay = () => { markActive(); setLeft(null) }
  return <Dialog title={t('auth.idleTitle')} onClose={stay}><div className="space-y-4 text-center"><p role="timer" className="num text-5xl font-bold">{left}</p><p className="text-muted">{t('auth.idleText')}</p><Button className="w-full" onClick={stay}>{t('auth.idleStay')}</Button></div></Dialog>
}
