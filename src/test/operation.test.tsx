import { QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { OperationDialog } from '../components/OperationDialog'
import * as api from '../lib/api'
import { userDb } from '../lib/db'
import { queryClient } from '../lib/queries'
import type { Product } from '../lib/types'
import { useSession } from '../stores/session'
import { useUi } from '../stores/ui'

const product = { id: 'p1', name: 'Savon', sku: 'S1', baseUnit: 'PIECE', packageType: 'CARTON', unitsPerPackage: 12, currentStock: 30, stockStatus: 'IN', currency: null } as unknown as Product
const open = () => { useUi.setState({ operation: { product, type: 'SALE' } }); render(<QueryClientProvider client={queryClient}><MemoryRouter><OperationDialog /></MemoryRouter></QueryClientProvider>) }
const asManager = () => useSession.setState({ status: 'user', user: { id: 'op', name: 'T', email: '', role: 'STOCK_MANAGER', mustChangePassword: false } })
const ok = { operationId: 'o', reference: 'VTE-000001', type: 'SALE', createdAt: '', lines: [{ movementId: 'm', productId: 'p1', productName: 'Savon', quantity: -14, stockBefore: 30, stockAfter: 16, stockStatus: 'IN', baseUnit: 'PIECE', packageType: 'CARTON', unitsPerPackage: 12 }] }
beforeEach(async () => { queryClient.clear(); useSession.setState({ status: 'user', user: { id: 'op', name: 'T', email: '', role: 'SUPERADMIN', mustChangePassword: false } }); await userDb('op').queue.clear(); vi.spyOn(api, 'get').mockResolvedValue({ financeEnabled: false }) })

describe('operation dialog', () => {
  it('shows success only after the server confirms, and ignores repeated clicks', async () => {
    let answer: (v: unknown) => void = () => {}; const send = vi.spyOn(api, 'send').mockReturnValue(new Promise((r) => { answer = r })); const u = userEvent.setup(); open()
    await u.type(screen.getByLabelText('Cartons'), '1'); await u.type(screen.getByLabelText('Pièces'), '2'); expect(screen.getByText('16')).toBeInTheDocument()
    const b = screen.getByRole('button', { name: /Confirmer 14/ }); await u.click(b); await u.click(b); expect(send).toHaveBeenCalledTimes(1); expect(screen.queryByText('Opération confirmée')).toBeNull()
    answer(ok); expect(await screen.findByText('Opération confirmée')).toBeInTheDocument(); expect(send.mock.calls[0]?.[2]).toMatchObject({ lines: [{ packages: 1, pieces: 2 }] })
  })
  it('blocks quantities above stock', async () => { const u = userEvent.setup(); open(); await u.type(screen.getByLabelText('Pièces'), '31'); expect(screen.getByRole('button', { name: /Confirmer/ })).toBeDisabled(); expect(screen.getByText(/Stock insuffisant/)).toBeInTheDocument() })
  it('shows the latest stock when someone else sold first', async () => { vi.spyOn(api, 'send').mockRejectedValue(new api.ApiError('INSUFFICIENT_STOCK', 409, { lines: [{ productName: 'Savon', currentStock: 4, requested: 10, baseUnit: 'PIECE' }] })); const u = userEvent.setup(); open(); await u.type(screen.getByLabelText('Pièces'), '10'); await u.click(screen.getByRole('button', { name: /Confirmer/ })); expect(await screen.findByRole('alert')).toHaveTextContent('il reste 4 pièces'); expect(screen.getByRole('button', { name: /Confirmer/ })).toBeDisabled() })
  it('queues with the same key when the answer never arrives', async () => { const send = vi.spyOn(api, 'send').mockRejectedValue(new api.ApiError('NETWORK_ERROR', 0, null)); const u = userEvent.setup(); open(); await u.type(screen.getByLabelText('Pièces'), '2'); await u.click(screen.getByRole('button', { name: /Confirmer/ })); expect(await screen.findByText('En attente de connexion')).toBeInTheDocument(); await waitFor(async () => expect((await userDb('op').queue.toArray())[0]).toMatchObject({ key: send.mock.calls[0]?.[3], status: 'PENDING' })) })
})
describe('operation dialog of a stock manager', () => {
  it('sends for confirmation and shows no stock, even when the device still holds a figure', async () => {
    asManager(); const send = vi.spyOn(api, 'send').mockResolvedValue({ id: 's', reference: 'SOU-000001', type: 'SALE', status: 'PENDING', createdAt: '' }); const u = userEvent.setup(); open()
    await u.type(screen.getByLabelText('Pièces'), '31'); expect(screen.queryByText(/en stock|Stock insuffisant|\b30\b/)).toBeNull()
    await u.click(screen.getByRole('button', { name: 'Envoyer 31 pièces' })); expect(await screen.findByText('Opération envoyée')).toBeInTheDocument(); expect(screen.queryByText('Opération confirmée')).toBeNull()
    expect(send.mock.calls.at(-1)?.slice(0, 3)).toEqual(['post', '/submissions', { type: 'SALE', lines: [{ productId: 'p1', packages: 0, pieces: 31 }] }])
  })
})
