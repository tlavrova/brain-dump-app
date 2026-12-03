import { ArrowUp } from 'lucide-react'
import { useRef } from 'react'
import { useLocation } from 'react-router'
import { useKeyboardInset } from '../../lib/useKeyboardInset'
import { CaptureStatus } from './CaptureStatus'
import { useCaptureForm } from './useCaptureForm'

/**
 * The one place to dump a thought, on every page.
 * Desktop: at the top of the page. Phone: above the tab bar, and above the keyboard
 * while typing. Behaviour lives in useCaptureForm; this file is the layout.
 */
export function CaptureBox() {
  const ref = useRef<HTMLTextAreaElement>(null)
  const form = useCaptureForm(ref)
  const keyboard = useKeyboardInset()
  // On the Inbox the new item appears right below, so no need to say "Saved".
  const onInbox = useLocation().pathname === '/'

  return (
    <form
      onSubmit={form.save}
      style={keyboard > 0 ? { bottom: keyboard } : undefined}
      className="fixed inset-x-0 bottom-[calc(4rem+env(safe-area-inset-bottom))] z-20 border-t border-zinc-200/80 bg-paper/95 px-3 py-2 backdrop-blur md:static md:z-auto md:mb-8 md:border-0 md:bg-transparent md:p-0 md:backdrop-blur-none dark:border-ink-700 dark:bg-ink-950/95 md:dark:bg-transparent"
    >
      <div className="flex items-end gap-2 rounded-2xl border border-zinc-300 bg-white p-1.5 pl-4 shadow-sm transition focus-within:border-brand-500 focus-within:ring-4 focus-within:ring-brand-500/15 dark:border-ink-700 dark:bg-ink-900">
        <label htmlFor="capture" className="sr-only">
          Capture a thought
        </label>
        <textarea
          id="capture"
          ref={ref}
          rows={1}
          value={form.text}
          onChange={(e) => form.setText(e.target.value)}
          onKeyDown={form.onKeyDown}
          maxLength={10_000}
          placeholder="What's on your mind?"
          enterKeyHint="send"
          className="min-h-11 flex-1 resize-none bg-transparent py-2.5 text-base leading-6 outline-none placeholder:text-zinc-400"
        />
        <button
          type="submit"
          disabled={!form.canSave}
          aria-label="Save"
          className="inline-flex size-11 shrink-0 items-center justify-center rounded-xl bg-brand-600 text-white transition hover:bg-brand-700 active:scale-95 disabled:bg-zinc-200 disabled:text-zinc-400 dark:disabled:bg-ink-800 dark:disabled:text-zinc-500"
        >
          <ArrowUp className="size-5" aria-hidden="true" />
        </button>
      </div>
      <CaptureStatus failed={form.failed} saved={form.saved && !onInbox} />
    </form>
  )
}
