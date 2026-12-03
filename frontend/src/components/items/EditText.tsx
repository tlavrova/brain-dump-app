import { useEffect, useId, useRef, useState } from 'react'
import { onEnter } from '../../lib/keys'
import { useAutosize } from '../../lib/useAutosize'

/**
 * Edit a text in place: Enter or Save keeps it, Esc or Cancel drops the change.
 * Emptying the text counts as Cancel.
 */
export function EditText({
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
  // Unique per box: several items can be in edit mode at once.
  const id = useId()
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

  return (
    <div>
      <label className="sr-only" htmlFor={id}>
        Edit
      </label>
      <textarea
        id={id}
        ref={ref}
        rows={1}
        value={text}
        maxLength={10_000}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={onEnter(save, { onEscape: onCancel })}
        className="-mx-2 -my-1 block w-full resize-none rounded-lg border border-brand-500 bg-white px-2 py-1 text-[15px] leading-6 ring-4 ring-brand-500/15 outline-none dark:bg-ink-900"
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
