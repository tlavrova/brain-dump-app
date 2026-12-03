import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { fakeApi } from './test/fakeApi'
import { renderAt } from './test/render'

describe('App', () => {
  it('sends a signed-out visitor to sign in', async () => {
    fakeApi({ signedIn: false })
    renderAt('/tasks')
    expect(await screen.findByRole('heading', { name: 'Sign in' })).toBeInTheDocument()
  })

  it('asks for a sign-in link with the CSRF header', async () => {
    const { fetch } = fakeApi({ signedIn: false })
    renderAt('/login')
    await userEvent.type(await screen.findByLabelText('Email'), 'me@example.com')
    await userEvent.click(screen.getByRole('button', { name: /email me a link/i }))

    expect(await screen.findByText('Check your email')).toBeInTheDocument()
    const [, init] = fetch.mock.calls.find(([u]) => u === '/api/auth/login')!
    expect(init?.method).toBe('POST')
    expect(JSON.parse(String(init?.body))).toEqual({ email: 'me@example.com' })
    expect((init?.headers as Record<string, string>)['X-Requested-With']).toBeTruthy()
  })

  it('shows the empty Inbox to a signed-in user', async () => {
    fakeApi()
    renderAt('/')
    expect(await screen.findByRole('heading', { name: 'Inbox' })).toBeInTheDocument()
    expect(await screen.findByText('Your inbox is empty')).toBeInTheDocument()
    // Both navs exist (sidebar for desktop, tab bar for phones); CSS shows one.
    expect(screen.getAllByRole('navigation', { name: 'Main' })).toHaveLength(2)
  })

  it.each([
    ['sidebar (desktop)', 0],
    ['top bar (phone)', 1],
  ])('signs out from the %s and goes back to sign in', async (_where, index) => {
    const { state } = fakeApi()
    renderAt('/')
    await screen.findByRole('heading', { name: 'Inbox' })
    await userEvent.click(screen.getAllByRole('button', { name: 'Sign out' })[index]!)

    expect(await screen.findByRole('heading', { name: 'Sign in' })).toBeInTheDocument()
    expect(state.calls.some((c) => c.url === '/api/auth/logout')).toBe(true)
  })
})
