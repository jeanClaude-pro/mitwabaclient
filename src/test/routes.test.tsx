import { render, screen, waitFor } from '@testing-library/react'
import { Outlet } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import App from '../App'
import { useSession } from '../stores/session'

vi.mock('../components/AppServices', () => ({ AppServices: () => null }))
vi.mock('../components/Layout', () => ({ Layout: () => <Outlet /> }))
vi.mock('../pages/Landing', () => ({ Landing: () => <h1>Sign-in landing</h1> }))
vi.mock('../pages/ProductForm', () => ({ default: () => <h1>Product registration</h1> }))
vi.mock('../pages/Submissions', () => ({ default: () => <h1>Reported operations</h1> }))
vi.mock('../pages/Users', () => ({ default: () => <h1>User administration</h1> }))

const viewer = { id: 'viewer', name: 'Test viewer', email: 'viewer@site.invalid', role: 'VIEWER', mustChangePassword: false } as const

beforeEach(() => {
  useSession.setState({ status: 'guest', user: null })
})

describe('application routes', () => {
  it('redirects unauthenticated product registration to sign-in', async () => {
    history.replaceState(null, '', '/products/new')
    render(<App />)
    expect(await screen.findByRole('heading', { name: 'Sign-in landing' })).toBeInTheDocument()
    await waitFor(() => expect(location.pathname).toBe('/login'))
  })

  it('blocks a viewer from registering products', async () => {
    history.replaceState(null, '', '/products/new')
    useSession.setState({ status: 'user', user: viewer })
    render(<App />)
    expect(await screen.findByRole('link', { name: 'Tableau de bord' })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Product registration' })).not.toBeInTheDocument()
  })

  it('opens a stock manager’s own operations as the home page', async () => {
    history.replaceState(null, '', '/')
    useSession.setState({ status: 'user', user: { ...viewer, role: 'STOCK_MANAGER' } })
    render(<App />)
    expect(await screen.findByRole('heading', { name: 'Reported operations' })).toBeInTheDocument()
  })

  it.each(['/products', '/products/new', '/products/p1', '/movements', '/corrections', '/stocktaking', '/reports', '/catalog', '/notifications', '/submissions'])('keeps a stock manager out of %s', async (path) => {
    history.replaceState(null, '', path)
    useSession.setState({ status: 'user', user: { ...viewer, role: 'STOCK_MANAGER' } })
    render(<App />)
    expect(await screen.findByRole('link', { name: 'Mes opérations' })).toBeInTheDocument()
  })

  it('allows a superadmin to register products', async () => {
    history.replaceState(null, '', '/products/new')
    useSession.setState({ status: 'user', user: { ...viewer, role: 'SUPERADMIN' } })
    render(<App />)
    expect(await screen.findByRole('heading', { name: 'Product registration' })).toBeInTheDocument()
  })

  it('reserves user administration for a superadmin', async () => {
    history.replaceState(null, '', '/users')
    useSession.setState({ status: 'user', user: { ...viewer, role: 'STOCK_MANAGER' } })
    render(<App />)
    expect(await screen.findByRole('link', { name: 'Mes opérations' })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'User administration' })).not.toBeInTheDocument()
  })
})
