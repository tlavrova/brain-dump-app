import { ArrowUp } from 'lucide-react'
import { useCallback, useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import { useLocation } from 'react-router'
import { useCapture } from '../../lib/items'
import { useAutosize } from '../../lib/useAutosize'
import { useKeyboardInset } from '../../lib/useKeyboardInset'
import { shortcutLabel, useCommandK } from '../../lib/useShortcut'


/**
 * The one place to dump a thought, on every page.
 * Desktop: at the top of the page. Phone: above the tab bar, and above the keyboard
 * while typing. Enter saves, Shift+Enter starts a new line, ⌘K focuses it from anywhere.
 */
export function CaptureBox() {
  const [text, setText] = useState('')
  const [saved, setSaved] = useState(false)
  const ref = useRef<HTMLTextAreaElement>(null)
  const capture = useCapture()
  const onInbox = useLocation().pathname === '/'
  const keyboard = useKeyboardInset()
  useAutosize(ref, text)
  useCommandK(useCallback(() => ref.current?.focus(), []))

  useEffect(() => {
    if (!saved) return
    const t = setTimeout(() => setSaved(false), 2500)
    return () => clearTimeout(t)
  }, [saved])

  function save(e?: FormEvent) {
    e?.preventDefault()
    const value = text.trim()
    if (!value) return
    // Clear at once, so the next thought can be typed straight away. Clearing only
    // after the server answered would wipe whatever was typed in the meantime.
    setText('')
    capture.mutate(value, {
      onSuccess: () => setSaved(true),
      // Put the text back, unless something new has been typed since.
      onError: () => setText((current) => current || value),
    })
  }

  function onKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    // isComposing: Enter that confirms an input-method word (e.g. Japanese) must not send.
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault()
      save()
    } else if (e.key === 'Escape') {
      ref.current?.blur()
    }
  }

  return (
    <form
      onSubmit={save}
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
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={onKeyDown}
          maxLength={10_000}
          placeholder="What's on your mind?"
          enterKeyHint="send"
          className="min-h-11 flex-1 resize-none bg-transparent py-2.5 text-base leading-6 outline-none placeholder:text-zinc-400"
        />
        <button
          type="submit"
          disabled={!text.trim()}
          aria-label="Save"
          className="inline-flex size-11 shrink-0 items-center justify-center rounded-xl bg-brand-600 text-white transition hover:bg-brand-700 active:scale-95 disabled:bg-zinc-200 disabled:text-zinc-400 dark:disabled:bg-ink-800 dark:disabled:text-zinc-500"
        >
          <ArrowUp className="size-5" aria-hidden="true" />
        </button>
      </div>
      {/* Phone: no empty line under the box; the hint is for keyboards only. */}
      <p
        aria-live="polite"
        className={`mt-1.5 min-h-5 px-1 text-xs text-zinc-500 dark:text-zinc-400 ${
          capture.isError || (saved && !onInbox) ? '' : 'max-md:mt-0 max-md:min-h-0'
        }`}
      >
        {capture.isError ? (
          <span className="text-red-600 dark:text-red-400">
            Couldn't save. Your text is still here; try again.
          </span>
        ) : saved && !onInbox ? (
          <span className="text-brand-600 dark:text-brand-400">Saved to Inbox</span>
        ) : (
          <span className="hidden md:inline">
            Enter to save · Shift+Enter for a new line · {shortcutLabel} from anywhere
          </span>
        )}
      </p>
    </form>
  )
}
