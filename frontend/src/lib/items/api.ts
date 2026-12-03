/** Items on the server: plain functions, no React. Used by the hooks, later by the offline queue. */
import { api } from '../api'

export type ItemStatus = 'open' | 'done'

export type Item = {
  id: string
  kind: string
  text: string
  status: ItemStatus
  done_at: string | null
  created_at: string
  updated_at: string
}

/** Where the next page starts: just after this item (time and id, so ties are never skipped). */
export type Cursor = { before: string; before_id: string } | null

export type ItemChange = { text?: string; status?: ItemStatus }

export function createCapture(text: string): Promise<Item> {
  return api<Item>('/captures', { method: 'POST', body: { text } })
}

export function listItems(status: ItemStatus, limit: number, cursor: Cursor = null): Promise<Item[]> {
  const params = new URLSearchParams({ status, limit: String(limit), ...cursor })
  return api<Item[]>(`/items?${params}`)
}

export function updateItem(id: string, change: ItemChange): Promise<Item> {
  return api<Item>(`/items/${id}`, { method: 'PATCH', body: change })
}

export function deleteItem(id: string): Promise<void> {
  return api<void>(`/items/${id}`, { method: 'DELETE' })
}
