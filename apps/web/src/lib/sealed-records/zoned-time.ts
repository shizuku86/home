/**
 * A time as the APIs took it: ISO 8601 with a zone, on a day that exists
 * (2026-02-30 is refused, not rolled over); its milliseconds, or undefined.
 */
export function zonedTimeOf(value: unknown): number | undefined {
  if (typeof value !== 'string') return undefined
  const match =
    /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?(Z|[+-](\d{2}):(\d{2}))$/.exec(
      value,
    )
  if (!match) return undefined
  const part = (index: number) => Number(match[index] ?? 0)
  const [year, month, date] = [part(1), part(2), part(3)]
  const calendar = new Date(Date.UTC(year, month - 1, date))
  if (
    calendar.getUTCMonth() !== month - 1 ||
    calendar.getUTCDate() !== date ||
    part(4) > 23 ||
    part(5) > 59 ||
    part(6) > 59 ||
    part(8) > 23 ||
    part(9) > 59
  )
    return undefined
  const ms = Date.parse(value)
  return Number.isNaN(ms) ? undefined : ms
}
