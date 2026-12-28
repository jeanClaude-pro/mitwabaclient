import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { IdleGuard } from '../components/IdleGuard'
import * as api from '../lib/api'
import { markActive } from '../lib/idle'
import { useSession } from '../stores/session'

const user = { id: 'u', name: 'U', email: 'u@x.cd', role: 'VIEWER' as const, mustChangePassword: false }
const pass = (s: number) => act(() => vi.advanceTimersByTimeAsync(s * 1000))
let send: ReturnType<typeof vi.spyOn>
beforeEach(() => { vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date'] }); vi.spyOn(api, 'logout').mockResolvedValue(undefined); send = vi.spyOn(api, 'send').mockResolvedValue({}); localStorage.setItem('mitwaba.user', JSON.stringify(user)); useSession.setState({ status: 'user', user, notice: null }); markActive() })
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); localStorage.clear() })

describe('five minutes without activity', () => {
  it('warns one minute before, then signs out and says why', async () => {
    render(<IdleGuard />); await pass(235); expect(screen.queryByText('Toujours là ?')).toBeNull()
    await pass(10); expect(screen.getByText('Toujours là ?')).toBeInTheDocument()
    await pass(56); expect(useSession.getState()).toMatchObject({ status: 'guest', user: null, notice: 'SESSION_IDLE' }); expect(localStorage.getItem('mitwaba.user')).toBeNull()
  })
  it('starts again at any action, and reports it to the server at most every 30 seconds', async () => {
    render(<IdleGuard />); await pass(250); fireEvent.keyDown(window, { key: 'a' }); await pass(1); expect(screen.queryByText('Toujours là ?')).toBeNull(); expect(send).toHaveBeenCalledTimes(1); expect(send).toHaveBeenCalledWith('post', '/auth/activity')
    for (let i = 0; i < 20; i++) { fireEvent.pointerDown(window); await pass(1.2) }
    expect(send).toHaveBeenCalledTimes(1); await pass(30); expect(send).toHaveBeenCalledTimes(2)
    await pass(240); expect(useSession.getState().status).toBe('user')
  })
  it('does not let the first movement after a long sleep reopen the session', () => {
    render(<IdleGuard />); vi.setSystemTime(Date.now() + 3_600_000); fireEvent.pointerMove(window); expect(useSession.getState()).toMatchObject({ status: 'guest', notice: 'SESSION_IDLE' })
  })
  it('asks to sign in again when the app is opened later, even without a connection', async () => {
    useSession.setState({ status: 'loading', user: null }); const refresh = vi.spyOn(api, 'refreshSession'); vi.setSystemTime(Date.now() + 301_000)
    await act(() => useSession.getState().boot()); expect(refresh).not.toHaveBeenCalled(); expect(useSession.getState()).toMatchObject({ status: 'guest', notice: 'SESSION_IDLE' })
  })
})
