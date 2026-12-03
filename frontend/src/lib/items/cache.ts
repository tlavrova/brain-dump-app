/** The item lists kept in the browser (TanStack Query cache), and changing them in place. */
import type { InfiniteData, QueryClient, QueryKey } from '@tanstack/react-query'
import type { Cursor, Item, ItemStatus } from './api'

export type Pages = InfiniteData<Item[], Cursor>
type Snapshot = [QueryKey, Pages | undefined][]

export const itemsKey = (status?: ItemStatus) => (status ? ['items', status] : ['items'])

/** Apply a change to every cached list (open and done). */
export function editLists(qc: QueryClient, edit: (items: Item[], status: ItemStatus) => Item[]) {
  for (const status of ['open', 'done'] as const) {
    qc.setQueryData<Pages>(itemsKey(status), (data) =>
      data ? { ...data, pages: data.pages.map((page) => edit(page, status)) } : data,
    )
  }
}

/** Put a new item at the top of a list. */
export function prepend(qc: QueryClient, item: Item) {
  qc.setQueryData<Pages>(itemsKey(item.status), (data) =>
    data ? { ...data, pages: [[item, ...(data.pages[0] ?? [])], ...data.pages.slice(1)] } : data,
  )
}

/** Replace an item where it is shown; drop it from a list whose status it no longer has. */
export function placeItem(items: Item[], status: ItemStatus, id: string, next: Item): Item[] {
  return items.flatMap((i) => (i.id !== id ? [i] : next.status === status ? [next] : []))
}

/**
 * Show a change at once, before the server answers ("optimistic").
 * Returns a snapshot; pass it to restore() if the server refuses.
 */
export async function optimistic(
  qc: QueryClient,
  edit: (items: Item[], status: ItemStatus) => Item[],
): Promise<Snapshot> {
  await qc.cancelQueries({ queryKey: itemsKey() }) // a late answer must not undo the change
  const snapshot = qc.getQueriesData<Pages>({ queryKey: itemsKey() })
  editLists(qc, edit)
  return snapshot
}

export function restore(qc: QueryClient, snapshot: Snapshot | undefined) {
  snapshot?.forEach(([key, data]) => qc.setQueryData(key, data))
}
