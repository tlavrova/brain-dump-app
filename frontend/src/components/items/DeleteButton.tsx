import { Trash2 } from 'lucide-react'
import { useFlash } from '../../lib/useFlash'

/** 🗑, then "Delete?" for 3 seconds: a second tap deletes, so one slip never does. */
export function DeleteButton({ onDelete }: { onDelete: () => void }) {
  const [confirming, askToConfirm] = useFlash(3000)

  if (confirming) {
    return (
      <button
        type="button"
        onClick={onDelete}
        className="h-9 shrink-0 rounded-lg bg-red-600 px-3 text-sm font-medium text-white hover:bg-red-700"
      >
        Delete?
      </button>
    )
  }
  return (
    <button
      type="button"
      onClick={askToConfirm}
      aria-label="Delete"
      className="-m-1 inline-flex size-11 shrink-0 items-center justify-center rounded-full text-zinc-400 transition hover:bg-zinc-100 hover:text-red-600 md:text-zinc-300 md:group-hover:text-zinc-400 dark:text-zinc-500 dark:hover:bg-ink-800 md:dark:text-zinc-600"
    >
      <Trash2 className="size-[18px]" aria-hidden="true" />
    </button>
  )
}
