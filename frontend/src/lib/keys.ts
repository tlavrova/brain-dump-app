import type { KeyboardEvent } from 'react'

/**
 * Key handler for a text box: Enter submits, Shift+Enter makes a new line, Esc calls onEscape.
 * Enter that confirms an input-method word (e.g. Japanese, Chinese) never submits.
 */
export function onEnter(submit: () => void, { onEscape }: { onEscape?: () => void } = {}) {
  return (e: KeyboardEvent<HTMLTextAreaElement | HTMLInputElement>) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault()
      submit()
    } else if (e.key === 'Escape' && onEscape) {
      e.preventDefault()
      onEscape()
    }
  }
}
