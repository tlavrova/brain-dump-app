import { describe, expect, it } from 'vitest'
import { timeAgo } from './time'

const now = Date.parse('2026-12-03T12:00:00Z')
const ago = (seconds: number) => new Date(now - seconds * 1000).toISOString()

describe('timeAgo', () => {
  it.each([
    [10, 'just now'],
    [44, 'just now'],
    [50, '50 seconds ago'],
    [5 * 60, '5 minutes ago'],
    [3 * 3600, '3 hours ago'],
    [24 * 3600, 'yesterday'],
    [3 * 86400, '3 days ago'],
  ])('%i seconds ago → "%s"', (seconds, expected) => {
    expect(timeAgo(ago(seconds), now)).toBe(expected)
  })

  it('shows a date after a week, with the year only when it is not this year', () => {
    expect(timeAgo('2026-11-20T12:00:00Z', now)).toBe('20 Nov')
    expect(timeAgo('2025-11-20T12:00:00Z', now)).toBe('20 Nov 2025')
  })
})
