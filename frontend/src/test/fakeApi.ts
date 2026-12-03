import { vi } from 'vitest'
import type { Item } from '../lib/items'

/**
 * An in-memory stand-in for the backend, installed as window.fetch.
 *
 * It follows the real backend's rules (sign-in, CSRF header, sorting, paging, text rules),
 * so a frontend test can't pass on behaviour the real server would refuse.
 * The helpers bend the next matching request: hold it, fail it, or change its answer.
 */

type Call = { method: string; url: string; body?: unknown }
type Ctx = { url: URL; body: unknown; id?: string }
type Route = [method: string, path: string, handler: (ctx: Ctx) => Response]
/** Changes the answer to one request: gets the normal answer lazily, returns what to send. */
type Hook = {
  method: string
  path: string
  run: (answer: () => Promise<Response>) => Promise<Response>
}

const MAX_TEXT = 10_000
const WRITES = new Set(['POST', 'PUT', 'PATCH', 'DELETE'])

const json = (body: unknown, status = 200) =>
  new Response(status === 204 ? null : JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })

/** Newest first by (time, id), the backend's order for both lists. */
const sortTime = (i: Item, status: string) => (status === 'done' ? (i.done_at ?? '') : i.created_at)
const newerFirst = (status: string) => (a: Item, b: Item) =>
  sortTime(b, status).localeCompare(sortTime(a, status)) || b.id.localeCompare(a.id)

let nextId = 0
const newId = (prefix: string) => `${prefix}-${String(++nextId).padStart(4, '0')}`

export function fakeApi({ signedIn = true, items = [] as Item[] } = {}) {
  const state = { signedIn, items: [...items], calls: [] as Call[] }
  const hooks: Hook[] = []
  let clock = Date.parse('2026-12-03T10:00:00Z')
  const tick = () => new Date((clock += 1000)).toISOString()

  /** Trimmed text, or a 422 like the backend's text rules. */
  function cleanText(text: unknown): string | Response {
    const value = String(text ?? '').trim()
    if (!value) return json({ detail: 'Text is empty' }, 422)
    if (value.length > MAX_TEXT) return json({ detail: 'Text is too long' }, 422)
    return value
  }

  const routes: Route[] = [
    ['GET', '/api/me', () =>
      state.signedIn ? json({ id: 'u1', email: 'me@example.com', timezone: 'UTC' }) : json({}, 401)],
    ['POST', '/api/auth/login', () => json({ ok: true }, 202)],
    ['POST', '/api/auth/logout', () => {
      state.signedIn = false
      return json(null, 204)
    }],

    ['POST', '/api/captures', ({ body }) => {
      const text = cleanText((body as { text?: unknown }).text)
      if (text instanceof Response) return text
      const now = tick()
      const item: Item = {
        id: newId('i'),
        kind: 'note',
        text,
        status: 'open',
        done_at: null,
        created_at: now,
        updated_at: now,
      }
      state.items.push(item)
      return json(item, 201)
    }],

    ['GET', '/api/items', ({ url }) => {
      const q = url.searchParams
      const status = q.get('status') ?? 'open'
      const limit = Number(q.get('limit') ?? 50)
      if (!['open', 'done'].includes(status) || !(limit >= 1 && limit <= 100)) {
        return json({ detail: 'Invalid parameters' }, 422)
      }
      let list = state.items.filter((i) => i.status === status).sort(newerFirst(status))
      const before = q.get('before')
      const beforeId = q.get('before_id')
      if (before) {
        list = list.filter((i) => {
          const t = sortTime(i, status)
          return t < before || (t === before && beforeId !== null && i.id < beforeId)
        })
      }
      return json(list.slice(0, limit))
    }],

    ['PATCH', '/api/items/:id', ({ id, body }) => {
      const item = state.items.find((i) => i.id === id)
      if (!item) return json({ detail: 'Item not found' }, 404)
      const change = body as { text?: unknown; status?: Item['status'] }
      if (change.text !== undefined) {
        const text = cleanText(change.text)
        if (text instanceof Response) return text
        item.text = text
      }
      const now = tick()
      if (change.status && change.status !== item.status) {
        item.status = change.status
        item.done_at = change.status === 'done' ? now : null
      }
      item.updated_at = now
      return json(item)
    }],

    ['DELETE', '/api/items/:id', ({ id }) => {
      const before = state.items.length
      state.items = state.items.filter((i) => i.id !== id)
      return state.items.length < before ? json(null, 204) : json({ detail: 'Item not found' }, 404)
    }],
  ]

  function handle(url: URL, method: string, body: unknown, headers: Headers): Response {
    // Same order as the backend: CSRF header first, then sign-in, then the route.
    if (WRITES.has(method) && !headers.get('X-Requested-With')) {
      return json({ detail: 'Missing CSRF header' }, 403)
    }
    for (const [m, pattern, handler] of routes) {
      if (m !== method) continue
      const id = matchPath(pattern, url.pathname)
      if (id === false) continue
      const open = pattern === '/api/me' || pattern.startsWith('/api/auth/')
      if (!open && !state.signedIn) return json({ detail: 'Not signed in' }, 401)
      return handler({ url, body, id: id ?? undefined })
    }
    return json({ detail: 'Not Found' }, 404)
  }

  const fetch = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init = {}) => {
    const url = new URL(String(input), 'http://test')
    const method = init.method ?? 'GET'
    const body = init.body ? JSON.parse(String(init.body)) : undefined
    state.calls.push({ method, url: url.pathname + url.search, body })
    const answer = async () => handle(url, method, body, new Headers(init.headers))
    const at = hooks.findIndex((h) => h.method === method && url.pathname.startsWith(h.path))
    if (at === -1) return answer()
    const [hook] = hooks.splice(at, 1)
    return hook!.run(answer)
  })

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

/** '/api/items/:id' vs a path: the id, null for a match without one, false for no match. */
function matchPath(pattern: string, path: string): string | null | false {
  if (!pattern.includes(':id')) return pattern === path ? null : false
  const prefix = pattern.slice(0, pattern.indexOf(':id'))
  const id = path.startsWith(prefix) ? path.slice(prefix.length) : ''
  return id && !id.includes('/') ? id : false
}

let seedClock = Date.parse('2026-12-03T09:00:00Z')

/**
 * A stored item for a test. Each call is one second older than the one before, so
 * items listed in a test show in the same order in the Open list.
 */
export function makeItem(text: string, extra: Partial<Item> = {}): Item {
  const created = new Date((seedClock -= 1000)).toISOString()
  return {
    id: newId('seed'),
    kind: 'note',
    text,
    status: 'open',
    done_at: null,
    created_at: created,
    updated_at: created,
    ...extra,
  }
}
