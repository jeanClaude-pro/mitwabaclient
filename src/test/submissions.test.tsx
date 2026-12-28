import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import '../i18n'
import * as api from '../lib/api'
import type { Role, Submission } from '../lib/types'
import Submissions from '../pages/Submissions'
import { useSession } from '../stores/session'

const line = { product: 'p1', productName: 'Savon', sku: 'S1', baseUnit: 'PIECE' as const, quantity: 4, entered: { packages: 0, pieces: 4, packageType: null, unitsPerPackage: 1 } }
const row = (stock?: number): Submission => ({ _id: 's1', reference: 'SOU-000001', type: 'SALE', lines: [line, line].map((l) => (stock === undefined ? l : { ...l, currentStock: stock })), reason: '', externalReference: '', status: 'PENDING', submittedByName: 'Marie', decidedByName: '', decidedAt: null, decisionNote: '', resultReference: '', createdAt: '2026-12-28T09:00:00.000Z' })
function open(role: Role, s: Submission) {
  useSession.setState({ status: 'user', user: { id: 'u', name: 'T', email: '', role, mustChangePassword: false } })
  vi.spyOn(api, 'getPage').mockResolvedValue({ items: [s], meta: { page: 1, limit: 20, total: 1, pages: 1 } })
  render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><MemoryRouter><Submissions /></MemoryRouter></QueryClientProvider>)
}
afterEach(() => vi.restoreAllMocks())

describe('reported operations', () => {
  it('gives a stock manager neither stock nor a way to decide', async () => {
    open('STOCK_MANAGER', row()); expect(await screen.findByText('Vente')).toBeInTheDocument()
    expect(screen.queryByText(/Stock/)).toBeNull(); expect(screen.queryByRole('button', { name: 'Confirmer' })).toBeNull(); expect(screen.queryByRole('button', { name: 'Refuser' })).toBeNull()
  })
  it('adds up lines of the same product when showing a superadmin the stock', async () => {
    open('SUPERADMIN', row(6)); expect(await screen.findByText('Stock : 6 → 2')).toBeInTheDocument(); expect(screen.getByText(/il reste 2 pièces/)).toBeInTheDocument()
  })
  it('refuses only with a reason', async () => {
    const send = vi.spyOn(api, 'send').mockResolvedValue({ status: 'REJECTED', operation: null }); const u = userEvent.setup(); open('SUPERADMIN', row(20))
    await u.click(await screen.findByRole('button', { name: 'Refuser' })); const refuse = screen.getAllByRole('button', { name: 'Refuser' }).at(-1)!; expect(refuse).toBeDisabled()
    await u.type(screen.getByLabelText('Motif'), 'Erreur'); await u.click(refuse); expect(send.mock.calls.at(-1)?.slice(0, 3)).toEqual(['post', '/submissions/s1/decision', { decision: 'REJECT', note: 'Erreur' }])
  })
})
