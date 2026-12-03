import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { describe, expect, it, vi } from 'vitest'
import { App } from './App'

type Handler = (url: string, init: RequestInit) => Response

function mockApi(handler: Handler) {
  return vi
    .spyOn(globalThis, 'fetch')
    .mockImplementation(async (input, init) => handler(String(input), init ?? {}))
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

function renderAt(path: string) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={[path]}>
        <App />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

describe('App', () => {
  it('sends a signed-out visitor to sign in', async () => {
    mockApi(() => json({ detail: 'Not signed in' }, 401))
    renderAt('/tasks')
    expect(await screen.findByRole('heading', { name: 'Sign in' })).toBeInTheDocument()
  })

  it('asks for a sign-in link with the CSRF header', async () => {
    const fetch = mockApi((url) => (url === '/api/me' ? json({}, 401) : json({ ok: true }, 202)))
    renderAt('/login')
    await userEvent.type(await screen.findByLabelText('Email'), 'me@example.com')
    await userEvent.click(screen.getByRole('button', { name: /email me a link/i }))

    expect(await screen.findByText('Check your email')).toBeInTheDocument()
    const [url, init] = fetch.mock.calls.find(([u]) => u === '/api/auth/login')!
    expect(url).toBe('/api/auth/login')
    expect(init?.method).toBe('POST')
    expect(JSON.parse(String(init?.body))).toEqual({ email: 'me@example.com' })
    expect((init?.headers as Record<string, string>)['X-Requested-With']).toBeTruthy()
  })

  it('shows the empty app to a signed-in user', async () => {
    mockApi(() => json({ id: '1', email: 'me@example.com', timezone: 'UTC' }))
    renderAt('/')
    expect(await screen.findByRole('heading', { name: 'Inbox' })).toBeInTheDocument()
    expect(screen.getByText('Your inbox is empty')).toBeInTheDocument()
    // Both navs exist (sidebar for desktop, tab bar for phones); CSS shows one.
    expect(screen.getAllByRole('navigation', { name: 'Main' })).toHaveLength(2)
  })

  it.each([
    ['sidebar (desktop)', 0],
    ['top bar (phone)', 1],
  ])('signs out from the %s and goes back to sign in', async (_where, index) => {
    let signedIn = true
    const fetch = mockApi((url) => {
      if (url === '/api/auth/logout') {
        signedIn = false
        return new Response(null, { status: 204 })
      }
      return signedIn ? json({ id: '1', email: 'me@example.com', timezone: 'UTC' }) : json({}, 401)
    })
    renderAt('/')
    await screen.findByRole('heading', { name: 'Inbox' })
    await userEvent.click(screen.getAllByRole('button', { name: 'Sign out' })[index]!)

    expect(await screen.findByRole('heading', { name: 'Sign in' })).toBeInTheDocument()
    expect(fetch.mock.calls.some(([u]) => u === '/api/auth/logout')).toBe(true)
  })
})
