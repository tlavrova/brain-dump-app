import { useState } from 'react'
import { useDeleteItem, useUpdateItem, type Item } from '../../lib/items'
import { timeAgo } from '../../lib/time'
import { DeleteButton } from './DeleteButton'
import { DoneToggle } from './DoneToggle'
import { EditText } from './EditText'

/** One item: tick it done, tap the text to edit, delete with two taps. */
export function ItemRow({ item }: { item: Item }) {
  const update = useUpdateItem()
  const remove = useDeleteItem()
  const [editing, setEditing] = useState(false)
  const done = item.status === 'done'

  return (
    <li className="group flex items-start gap-3 rounded-xl px-2 py-2 transition-colors hover:bg-white md:px-3 dark:hover:bg-ink-900">
      <DoneToggle
        done={done}
        onToggle={() => update.mutate({ id: item.id, status: done ? 'open' : 'done' })}
      />

      <div className="min-w-0 flex-1 pt-1">
        {editing ? (
          <EditText
            initial={item.text}
            onSave={(text) => {
              setEditing(false)
              if (text !== item.text) update.mutate({ id: item.id, text })
            }}
            onCancel={() => setEditing(false)}
          />
        ) : (
          <button
            type="button"
            onClick={() => setEditing(true)}
            className={`block w-full cursor-text text-left text-[15px] leading-6 break-words whitespace-pre-wrap ${
              done ? 'text-zinc-400 line-through dark:text-zinc-500' : ''
            }`}
          >
            {item.text}
          </button>
        )}
        <p className="mt-0.5 text-xs text-zinc-400 dark:text-zinc-500">
          <time dateTime={item.created_at} title={new Date(item.created_at).toLocaleString()}>
            {timeAgo(item.created_at)}
          </time>
        </p>
      </div>

      <DeleteButton onDelete={() => remove.mutate(item.id)} />
    </li>
  )
}
