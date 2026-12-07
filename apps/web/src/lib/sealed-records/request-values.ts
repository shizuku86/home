// A record's fields as the APIs took them: requests are checked here, in the
// browser, the same way.

/** A whole number from `min` to `max`. */
export const isInt = (
  value: unknown,
  min: number,
  max: number,
): value is number =>
  typeof value === 'number' &&
  Number.isInteger(value) &&
  value >= min &&
  value <= max

/** A text as the API takes it: trimmed, then `min` to `max` characters. */
export function textOf(value: unknown, min: number, max: number) {
  if (typeof value !== 'string') return undefined
  const text = value.trim()
  return text.length >= min && text.length <= max ? text : undefined
}

/** A real calendar day as `YYYY-MM-DD`. */
export function isDate(value: unknown): value is string {
  if (typeof value !== 'string') return false
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value)
  if (!match) return false
  const [year, month, day] = [match[1], match[2], match[3]].map(Number)
  const date = new Date(Date.UTC(year, month - 1, day))
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  )
}
