/** `2026-12-03`: a date input's value for the local day of `date`. */
export function dateValue(date: Date) {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

/** `07:30`: a time input's value. */
export function timeValue(date: Date) {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${pad(date.getHours())}:${pad(date.getMinutes())}`
}

/** The local moment of a date and a time input. */
export function joinDateTime(date: string, time: string) {
  const [y, m, d] = date.split('-').map(Number)
  const [h, min] = time.split(':').map(Number)
  const at = new Date(y, m - 1, d, h, min, 0, 0)
  return Number.isFinite(at.getTime()) ? at : undefined
}

/**
 * When a typed time happened. Without a time, now. With the date left as
 * today, a time still to come is taken as yesterday's (23:30 typed in the
 * morning is last night).
 */
export function typedMoment(
  input: { date: string; time: string; dateChanged: boolean },
  now = new Date(),
) {
  if (!input.time) return now
  const at = joinDateTime(input.date, input.time)
  if (!at) return undefined
  if (at > now && !input.dateChanged) at.setDate(at.getDate() - 1)
  return at > now ? undefined : at
}
