import {
  useInfiniteQuery,
  useMutation,
  useQueryClient,
  type InfiniteData,
  type QueryClient,
} from '@tanstack/react-query'
import { api } from './api'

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

const PAGE = 50
/** Where the next page starts: just after this item (time and id, so ties are never skipped). */
type Cursor = { before: string; before_id: string } | null
type Pages = InfiniteData<Item[], Cursor>

export const itemsKey = (status?: ItemStatus) => (status ? ['items', status] : ['items'])

/** Items with this status, newest first, 50 at a time. */
export function useItems(status: ItemStatus) {
  return useInfiniteQuery({
    queryKey: itemsKey(status),
    queryFn: ({ pageParam }) => {
      const params = new URLSearchParams({ status, limit: String(PAGE), ...pageParam })
      return api<Item[]>(`/items?${params}`)
    },
    initialPageParam: null as Cursor,
    getNextPageParam: (last): Cursor => {
      const end = last[last.length - 1]
      return last.length === PAGE && end ? { before: end.created_at, before_id: end.id } : null
    },
  })
}

/** Apply a change to every cached list of items (open and done). */
function editCachedLists(qc: QueryClient, edit: (items: Item[], status: ItemStatus) => Item[]) {
  for (const status of ['open', 'done'] as const) {
    qc.setQueryData<Pages>(itemsKey(status), (data) =>
      data ? { ...data, pages: data.pages.map((page) => edit(page, status)) } : data,
    )
  }
}

export function useCapture() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (text: string) => api<Item>('/captures', { method: 'POST', body: { text } }),
    onSuccess: (item) => {
      qc.setQueryData<Pages>(itemsKey('open'), (data) =>
        data
          ? { ...data, pages: [[item, ...(data.pages[0] ?? [])], ...data.pages.slice(1)] }
          : data,
      )
    },
  })
}

type Patch = { id: string; text?: string; status?: ItemStatus }

export function useUpdateItem() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, ...body }: Patch) =>
      api<Item>(`/items/${id}`, { method: 'PATCH', body }),
    // Optimistic: the change shows at once; it is rolled back if the server says no.
    onMutate: async (patch) => {
      await qc.cancelQueries({ queryKey: itemsKey() })
      const before = qc.getQueriesData<Pages>({ queryKey: itemsKey() })
      editCachedLists(qc, (items, status) =>
        items.flatMap((i) => {
          if (i.id !== patch.id) return [i]
          const next = { ...i, ...patch }
          return next.status === status ? [next] : []
        }),
      )
      return { before }
    },
    onError: (_e, _patch, ctx) => ctx?.before.forEach(([key, data]) => qc.setQueryData(key, data)),
    onSettled: (_d, _e, patch) => {
      // A status change moves the item to the other list: refetch that one.
      if (patch.status) qc.invalidateQueries({ queryKey: itemsKey() })
    },
  })
}

export function useDeleteItem() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => api(`/items/${id}`, { method: 'DELETE' }),
    onMutate: async (id) => {
      await qc.cancelQueries({ queryKey: itemsKey() })
      const before = qc.getQueriesData<Pages>({ queryKey: itemsKey() })
      editCachedLists(qc, (items) => items.filter((i) => i.id !== id))
      return { before }
    },
    onError: (_e, _id, ctx) => ctx?.before.forEach(([key, data]) => qc.setQueryData(key, data)),
  })
}
