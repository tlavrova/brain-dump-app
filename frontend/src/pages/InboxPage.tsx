import { CircleCheckBig, Inbox } from 'lucide-react'
import { useState } from 'react'
import { EmptyState } from '../components/EmptyState'
import { ItemRow } from '../components/items/ItemRow'
import { useItems, type ItemStatus } from '../lib/items'
import { shortcutLabel } from '../lib/useShortcut'

const tabs: { status: ItemStatus; label: string }[] = [
  { status: 'open', label: 'Open' },
  { status: 'done', label: 'Done' },
]

export function InboxPage() {
  const [status, setStatus] = useState<ItemStatus>('open')
  const query = useItems(status)
  const items = query.data?.pages.flat() ?? []

  return (
    <>
      <div className="flex items-center justify-between gap-4">
        <h1 className="text-2xl font-semibold tracking-tight md:text-3xl">Inbox</h1>
        <div role="tablist" aria-label="Show" className="flex rounded-xl bg-zinc-200/60 p-1 dark:bg-ink-800">
          {tabs.map((t) => (
            <button
              key={t.status}
              type="button"
              role="tab"
              aria-selected={status === t.status}
              onClick={() => setStatus(t.status)}
              className={`h-9 rounded-lg px-4 text-sm font-medium transition ${
                status === t.status
                  ? 'bg-white text-zinc-900 shadow-sm dark:bg-ink-700 dark:text-zinc-100'
                  : 'text-zinc-500 hover:text-zinc-800 dark:text-zinc-400 dark:hover:text-zinc-200'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-4" role="tabpanel">
        {query.isPending ? (
          <ul aria-label="Loading" className="space-y-2">
            {[0, 1, 2].map((n) => (
              <li key={n} className="h-14 animate-pulse rounded-xl bg-zinc-200/60 dark:bg-ink-800" />
            ))}
          </ul>
        ) : query.isError ? (
          <p role="alert" className="rounded-xl bg-red-50 p-4 text-sm text-red-700 dark:bg-red-500/10 dark:text-red-300">
            Couldn't load your items.{' '}
            <button type="button" onClick={() => query.refetch()} className="font-medium underline">
              Try again
            </button>
          </p>
        ) : items.length === 0 ? (
          status === 'open' ? (
            <EmptyState
              icon={Inbox}
              title="Your inbox is empty"
              text={`Type anything into the box above and press Enter. Press ${shortcutLabel} to jump there from any page.`}
            />
          ) : (
            <EmptyState
              icon={CircleCheckBig}
              title="Nothing done yet"
              text="Tick an item in Open and it moves here."
            />
          )
        ) : (
          <>
            <ul className="-mx-2 md:-mx-3">
              {items.map((item) => (
                <ItemRow key={item.id} item={item} />
              ))}
            </ul>
            {query.hasNextPage && (
              <button
                type="button"
                onClick={() => query.fetchNextPage()}
                disabled={query.isFetchingNextPage}
                className="mt-4 h-10 w-full rounded-xl text-sm font-medium text-zinc-600 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-ink-800"
              >
                {query.isFetchingNextPage ? 'Loading…' : 'Show more'}
              </button>
            )}
          </>
        )}
      </div>
    </>
  )
}
