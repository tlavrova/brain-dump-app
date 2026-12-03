import { useLayoutEffect, type RefObject } from 'react'

/** Grow a textarea with its text, up to maxPx, then scroll. */
export function useAutosize(ref: RefObject<HTMLTextAreaElement | null>, value: string, maxPx = 240) {
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${Math.min(el.scrollHeight, maxPx)}px`
    el.style.overflowY = el.scrollHeight > maxPx ? 'auto' : 'hidden'
  }, [ref, value, maxPx])
}
