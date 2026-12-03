/** React hooks for items: server calls (api.ts) + keeping the shown lists in step (cache.ts). */
import { useInfiniteQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import {
  createCapture,
  deleteItem,
  listItems,
  updateItem,
  type Cursor,
  type ItemChange,
  type ItemStatus,
} from './api'
import { itemsKey, optimistic, placeItem, prepend, restore, type Pages } from './cache'

const PAGE = 50

/** Open: newest captured first. Done: most recently done first. 50 at a time. */
export function useItems(status: ItemStatus) {
  return useInfiniteQuery({
    queryKey: itemsKey(status),
    queryFn: ({ pageParam }) => listItems(status, PAGE, pageParam),
    initialPageParam: null as Cursor,
    getNextPageParam: (last): Cursor => {
      const end = last[last.length - 1]
      if (last.length < PAGE || !end) return null
      // Continue from the time the list is sorted by.
      const before = status === 'done' ? (end.done_at ?? end.created_at) : end.created_at
      return { before, before_id: end.id }
    },
  })
}

export function useCapture() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: createCapture,
    onSuccess: (item) => prepend(qc, item),
  })
}

export function useUpdateItem() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, ...change }: ItemChange & { id: string }) => updateItem(id, change),
    onMutate: (patch) =>
      optimistic(qc, (items, status) => {
        const current = items.find((i) => i.id === patch.id)
        return current ? placeItem(items, status, patch.id, { ...current, ...patch }) : items
      }),
    onError: (_e, _patch, snapshot) => restore(qc, snapshot),
    onSuccess: (saved) => {
      // The server's version wins (trimmed text, updated_at, done_at).
      qc.setQueriesData<Pages>({ queryKey: itemsKey(saved.status) }, (data) =>
        data
          ? { ...data, pages: data.pages.map((p) => placeItem(p, saved.status, saved.id, saved)) }
          : data,
      )
    },
    onSettled: (_d, _e, patch) => {
      // A status change moves the item to the other list: refetch, so it shows up there.
      if (patch.status) qc.invalidateQueries({ queryKey: itemsKey() })
    },
  })
}

export function useDeleteItem() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: deleteItem,
    onMutate: (id) => optimistic(qc, (items) => items.filter((i) => i.id !== id)),
    onError: (_e, _id, snapshot) => restore(qc, snapshot),
  })
}
