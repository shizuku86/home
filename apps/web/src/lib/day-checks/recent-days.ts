import { dateValue } from '../sleep/moment-input'

/** The latest `count` days up to `today` (`2026-12-18`), the newest first. */
export function recentDays(today: string, count: number) {
  const [y, m, d] = today.split('-').map(Number)
  return Array.from({ length: count }, (_, i) =>
    dateValue(new Date(y, m - 1, d - i)),
  )
}
