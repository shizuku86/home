import { dateValue } from '../sleep/moment-input'
import type { WeightRecord } from './weight-types'

/**
 * The records of the last `days` days up to `today` (a local day as
 * `2026-12-18`), and what they say: the latest, its change from the
 * first of the period, and the average.
 */
export function weightPeriod(
  records: WeightRecord[],
  days: number,
  today: string,
) {
  const [y, m, d] = today.split('-').map(Number)
  const from = dateValue(new Date(y, m - 1, d - (days - 1)))
  const shown = records
    .filter((r) => r.day >= from && r.day <= today)
    .sort((a, b) => a.day.localeCompare(b.day))
  const first = shown.at(0)
  const last = shown.at(-1)
  const round = (kg: number) => Math.round(kg * 10) / 10
  return {
    from,
    to: today,
    records: shown,
    latest: last,
    change:
      first && last && shown.length > 1 ? round(last.kg - first.kg) : null,
    average: shown.length
      ? round(shown.reduce((sum, r) => sum + r.kg, 0) / shown.length)
      : null,
  }
}
