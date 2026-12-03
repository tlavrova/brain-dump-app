import { useCallback, useEffect, useState } from 'react'

/**
 * A flag that turns itself off after `ms`: "Saved to Inbox", "Delete?".
 * Returns [on, show, hide].
 */
export function useFlash(ms: number): [boolean, () => void, () => void] {
  const [on, setOn] = useState(false)
  useEffect(() => {
    if (!on) return
    const t = setTimeout(() => setOn(false), ms)
    return () => clearTimeout(t)
  }, [on, ms])
  return [on, useCallback(() => setOn(true), []), useCallback(() => setOn(false), [])]
}
