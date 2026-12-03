import { shortcutLabel } from '../../lib/useShortcut'

/**
 * The line under the capture box: an error, "Saved to Inbox", or (keyboards only) a hint.
 * On phones it takes no space when there is nothing to say.
 */
export function CaptureStatus({ failed, saved }: { failed: boolean; saved: boolean }) {
  const message = failed || saved
  return (
    <p
      aria-live="polite"
      className={`mt-1.5 min-h-5 px-1 text-xs text-zinc-500 dark:text-zinc-400 ${
        message ? '' : 'max-md:mt-0 max-md:min-h-0'
      }`}
    >
      {failed ? (
        <span className="text-red-600 dark:text-red-400">
          Couldn't save. Your text is still here; try again.
        </span>
      ) : saved ? (
        <span className="text-brand-600 dark:text-brand-400">Saved to Inbox</span>
      ) : (
        <span className="hidden md:inline">
          Enter to save · Shift+Enter for a new line · {shortcutLabel} from anywhere
        </span>
      )}
    </p>
  )
}
