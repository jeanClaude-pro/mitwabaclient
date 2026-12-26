import { send } from './api'

export const pushSupported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window
export const pushActive = async () => pushSupported() && !!(await (await navigator.serviceWorker.getRegistration())?.pushManager.getSubscription())
export async function enablePush(publicKey: string): Promise<'on' | 'denied'> {
  if ((await Notification.requestPermission()) !== 'granted') return 'denied'
  const reg = await navigator.serviceWorker.ready; const raw = atob(publicKey.replace(/-/g, '+').replace(/_/g, '/'))
  const j = (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: Uint8Array.from(raw, (c) => c.charCodeAt(0)) })).toJSON()
  await send('put', '/notifications/push', { endpoint: j.endpoint, keys: { p256dh: j.keys?.p256dh, auth: j.keys?.auth } }); return 'on'
}
export async function disablePush() { const s = await (await navigator.serviceWorker.ready).pushManager.getSubscription(); if (s) { await send('delete', '/notifications/push', { endpoint: s.endpoint }); await s.unsubscribe() } }
