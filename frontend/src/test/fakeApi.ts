import { vi } from 'vitest'
import type { Item } from '../lib/items'

type Call = { method: string; url: string; body?: unknown }
/** Changes the answer to one request: gets the normal answer lazily, returns what to send. */
type Hook = { method: string; path: string; run: (answer: () => Promise<Response>) => Promise<Response> }

/**
 * An in-memory stand-in for the backend, installed as window.fetch.
 * The helpers bend the next matching request: hold it, fail it, or change its answer.
 */
export function fakeApi({ signedIn = true, items = [] as Item[] } = {}) {
  const state = { signedIn, items: [...items], calls: [] as Call[] }
  const hooks: Hook[] = []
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
    const answer = () => handle(url, method, body)
    const at = hooks.findIndex((h) => h.method === method && url.pathname.startsWith(h.path))
    if (at === -1) return answer()
    const [hook] = hooks.splice(at, 1)
    return hook!.run(answer)
  })

  async function handle(url: URL, method: string, body: unknown): Promise<Response> {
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
      if (status === 'done') {
        list = [...list].sort((a, b) => (b.done_at ?? '').localeCompare(a.done_at ?? ''))
      }
      const after = url.searchParams.get('before_id')
      if (after) list = list.slice(list.findIndex((i) => i.id === after) + 1)
      return json(list.slice(0, limit))
    }
    const match = path.match(/^\/api\/items\/(.+)$/)
    const item = match && state.items.find((i) => i.id === match[1])
    if (match && !item) return json({ detail: 'Item not found' }, 404)
    if (item && method === 'PATCH') {
      const change = body as Partial<Item>
      if (change.status && change.status !== item.status) {
        clock += 1000
        item.done_at = change.status === 'done' ? new Date(clock).toISOString() : null
      }
      Object.assign(item, change)
      return json(item)
    }
    if (item && method === 'DELETE') {
      state.items = state.items.filter((i) => i !== item)
      return json(null, 204)
    }
    return json({ detail: 'Not Found' }, 404)
  }

  return {
    state,
    fetch,
    /** Requests sent with this method to this path (query string ignored). */
    sent: (method: string, path: string) =>
      state.calls.filter((c) => c.method === method && c.url.split('?')[0] === path),
    /** Hold the next matching request until release() is called, like a slow network. */
    holdNext(method: string, path: string): () => void {
      let release!: () => void
      const held = new Promise<void>((r) => (release = r))
      hooks.push({
        method,
        path,
        run: async (answer) => {
          await held
          return answer()
        },
      })
      return release
    },
    /** The next matching request fails with this status; nothing changes on the "server". */
    failNext(method: string, path: string, status = 500) {
      hooks.push({ method, path, run: async () => json({ detail: 'Server error' }, status) })
    },
    /** The next matching request gets a changed answer. */
    changeNext(method: string, path: string, change: (body: Record<string, unknown>) => unknown) {
      hooks.push({
        method,
        path,
        run: async (answer) => json(change(await (await answer()).json())),
      })
    },
  }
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
