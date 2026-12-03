import { Check } from 'lucide-react'

/** The round tick in front of an item. */
export function DoneToggle({ done, onToggle }: { done: boolean; onToggle: () => void }) {
  return (
    <button
      type="button"
      onClick={onToggle}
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
  )
}
