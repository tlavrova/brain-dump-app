import { vi } from 'vitest'
import type { Item } from '../lib/items'

/** An in-memory stand-in for the backend, installed as window.fetch. */
export function fakeApi({ signedIn = true, items = [] as Item[] } = {}) {
  const state = { signedIn, items: [...items], calls: [] as { method: string; url: string; body?: unknown }[] }
  let clock = Date.parse('2026-12-03T10:00:00Z')
  const json = (body: unknown, status = 200) =>
    new Response(status === 204 ? null : JSON.stringify(body), {
      status,
      headers: { 'Content-Type': 'application/json' },
    })

  const fetch = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init = {}) => {
    const url = new URL(String(input), 'http://test')
    const method = init.method ?? 'GET'
    const body = init.body ? JSON.parse(String(init.body)) : undefined
    state.calls.push({ method, url: url.pathname + url.search, body })
    const path = url.pathname

    if (path === '/api/me') {
      return state.signedIn ? json({ id: 'u1', email: 'me@example.com', timezone: 'UTC' }) : json({}, 401)
    }
    if (path === '/api/auth/login') return json({ ok: true }, 202)
    if (path === '/api/auth/logout') {
      state.signedIn = false
      return json(null, 204)
    }
    if (!state.signedIn) return json({ detail: 'Not signed in' }, 401)

    if (path === '/api/captures' && method === 'POST') {
      clock += 1000
      const now = new Date(clock).toISOString()
      const item: Item = {
        id: `i${state.items.length + 1}`,
        kind: 'note',
        text: (body as { text: string }).text,
        status: 'open',
        done_at: null,
        created_at: now,
        updated_at: now,
      }
      state.items.unshift(item)
      return json(item, 201)
    }
    if (path === '/api/items' && method === 'GET') {
      const status = url.searchParams.get('status') ?? 'open'
      const limit = Number(url.searchParams.get('limit') ?? 50)
      let list = state.items.filter((i) => i.status === status)
      const after = url.searchParams.get('before_id')
      if (after) list = list.slice(list.findIndex((i) => i.id === after) + 1)
      return json(list.slice(0, limit))
    }
    const match = path.match(/^\/api\/items\/(.+)$/)
    const item = match && state.items.find((i) => i.id === match[1])
    if (match && !item) return json({ detail: 'Item not found' }, 404)
    if (item && method === 'PATCH') {
      Object.assign(item, body)
      return json(item)
    }
    if (item && method === 'DELETE') {
      state.items = state.items.filter((i) => i !== item)
      return json(null, 204)
    }
    return json({ detail: 'Not Found' }, 404)
  })
  return { state, fetch }
}

export function makeItem(text: string, extra: Partial<Item> = {}): Item {
  return {
    id: `seed-${text.replace(/\W+/g, '-')}`,
    kind: 'note',
    text,
    status: 'open',
    done_at: null,
    created_at: '2026-12-03T09:00:00Z',
    updated_at: '2026-12-03T09:00:00Z',
    ...extra,
  }
}
