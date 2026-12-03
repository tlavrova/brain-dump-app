import { useCallback, useState, type FormEvent, type KeyboardEvent, type RefObject } from 'react'
import { useCapture } from '../../lib/items'
import { onEnter } from '../../lib/keys'
import { useAutosize } from '../../lib/useAutosize'
import { useFlash } from '../../lib/useFlash'
import { useCommandK } from '../../lib/useShortcut'

/**
 * Everything the capture box does; CaptureBox only lays it out.
 * The component owns the textarea ref and passes it in (React's rules: refs stay out of render).
 */
export function useCaptureForm(ref: RefObject<HTMLTextAreaElement | null>) {
  const [text, setText] = useState('')
  const [saved, showSaved] = useFlash(2500)
  const capture = useCapture()
  useAutosize(ref, text)
  useCommandK(useCallback(() => ref.current?.focus(), [ref]))

  function save(e?: FormEvent) {
    e?.preventDefault()
    const value = text.trim()
    if (!value) return
    // Clear at once, so the next thought can be typed straight away. Clearing only
    // after the server answered would wipe whatever was typed in the meantime.
    setText('')
    capture.mutate(value, {
      onSuccess: showSaved,
      // Put the text back, unless something new has been typed since.
      onError: () => setText((current) => current || value),
    })
  }

  function onKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    onEnter(save, { onEscape: () => ref.current?.blur() })(e)
  }

  return {
    text,
    setText,
    save,
    canSave: text.trim().length > 0,
    onKeyDown,
    saved,
    failed: capture.isError,
  }
}
