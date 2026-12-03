import { Check, Trash2 } from 'lucide-react'
import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { useDeleteItem, useUpdateItem, type Item } from '../../lib/items'
import { timeAgo } from '../../lib/time'
import { useAutosize } from '../../lib/useAutosize'

/** One item: tick it done, tap the text to edit, delete with two taps. */
export function ItemRow({ item }: { item: Item }) {
  const update = useUpdateItem()
  const remove = useDeleteItem()
  const [editing, setEditing] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const done = item.status === 'done'

  useEffect(() => {
    if (!confirmDelete) return
    const t = setTimeout(() => setConfirmDelete(false), 3000)
    return () => clearTimeout(t)
  }, [confirmDelete])

  return (
    <li className="group flex items-start gap-3 rounded-xl px-2 py-2 transition-colors hover:bg-white md:px-3 dark:hover:bg-ink-900">
      <button
        type="button"
        onClick={() => update.mutate({ id: item.id, status: done ? 'open' : 'done' })}
        aria-label={done ? 'Mark as not done' : 'Mark as done'}
        aria-pressed={done}
        className="-m-1.5 inline-flex size-11 shrink-0 items-center justify-center rounded-full"
      >
        <span
          className={`flex size-6 items-center justify-center rounded-full border-2 transition ${
            done
              ? 'border-brand-600 bg-brand-600 text-white'
              : 'border-zinc-300 text-transparent hover:border-brand-500 dark:border-zinc-600'
          }`}
        >
          <Check className="size-3.5" strokeWidth={3} aria-hidden="true" />
        </span>
      </button>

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

      {confirmDelete ? (
        <button
          type="button"
          onClick={() => remove.mutate(item.id)}
          className="h-9 shrink-0 rounded-lg bg-red-600 px-3 text-sm font-medium text-white hover:bg-red-700"
        >
          Delete?
        </button>
      ) : (
        <button
          type="button"
          onClick={() => setConfirmDelete(true)}
          aria-label="Delete"
          className="-m-1 inline-flex size-11 shrink-0 items-center justify-center rounded-full text-zinc-400 transition hover:bg-zinc-100 hover:text-red-600 md:text-zinc-300 md:group-hover:text-zinc-400 dark:text-zinc-500 dark:hover:bg-ink-800 md:dark:text-zinc-600"
        >
          <Trash2 className="size-[18px]" aria-hidden="true" />
        </button>
      )}
    </li>
  )
}

function EditText({
  initial,
  onSave,
  onCancel,
}: {
  initial: string
  onSave: (text: string) => void
  onCancel: () => void
}) {
  const [text, setText] = useState(initial)
  const ref = useRef<HTMLTextAreaElement>(null)
  useAutosize(ref, text)

  useEffect(() => {
    const el = ref.current
    if (!el) return
    el.focus()
    el.setSelectionRange(el.value.length, el.value.length)
  }, [])

  function save() {
    const value = text.trim()
    if (value) onSave(value)
    else onCancel()
  }

  function onKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault()
      save()
    } else if (e.key === 'Escape') {
      e.preventDefault()
      onCancel()
    }
  }

  return (
    <div>
      <label className="sr-only" htmlFor="edit-item">
        Edit
      </label>
      <textarea
        id="edit-item"
        ref={ref}
        rows={1}
        value={text}
        maxLength={10_000}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={onKeyDown}
        className="block w-full resize-none rounded-lg border border-brand-500 bg-white px-2 py-1 text-[15px] leading-6 outline-none ring-4 ring-brand-500/15 -mx-2 -my-1 dark:bg-ink-900"
      />
      <div className="mt-2 flex gap-2">
        <button
          type="button"
          onClick={save}
          className="h-9 rounded-lg bg-brand-600 px-3 text-sm font-medium text-white hover:bg-brand-700"
        >
          Save
        </button>
        <button
          type="button"
          onClick={onCancel}
          className="h-9 rounded-lg px-3 text-sm font-medium text-zinc-600 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-ink-800"
        >
          Cancel
        </button>
      </div>
    </div>
  )
}
