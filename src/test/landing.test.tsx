import { QueryClientProvider } from '@tanstack/react-query'
import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, expect, it, vi } from 'vitest'
import '../i18n'
import * as api from '../lib/api'
import { queryClient } from '../lib/queries'
import { Landing } from '../pages/Landing'

afterEach(() => { vi.restoreAllMocks(); queryClient.clear() })

it('keeps what was typed in the sign-up form when a sleeping server finally answers', async () => {
  let answer: (v: unknown) => void = () => undefined
  vi.spyOn(api, 'get').mockReturnValue(new Promise((r) => { answer = r }))
  render(<QueryClientProvider client={queryClient}><MemoryRouter initialEntries={['/signup']}><Landing /></MemoryRouter></QueryClientProvider>)
  await userEvent.type(screen.getByLabelText('Nom'), 'Grace')
  await act(async () => { answer({ businessName: 'Boutique', logoKey: null, defaultLanguage: 'fr', signupEnabled: true, firstAccount: false }) })
  expect(await screen.findByRole('heading', { name: 'Boutique' })).toBeInTheDocument()
  expect(screen.getByLabelText('Nom')).toHaveValue('Grace')
})
