// The checks on the fields of a public shelf as the browser sends it.

/** A whole number from `min` to `max`. */
export const whole = (
  value: unknown,
  min: number,
  max: number,
): value is number =>
  typeof value === 'number' &&
  Number.isInteger(value) &&
  value >= min &&
  value <= max

/** A string up to `max` characters. */
export const isText = (value: unknown, max: number): value is string =>
  typeof value === 'string' && [...value].length <= max

/** A string up to `max` characters, or null: undefined if neither. */
export function optional(value: unknown, max: number) {
  if (value === undefined || value === null) return null
  return isText(value, max) ? value : undefined
}

/** Up to `count` strings of up to `max` characters; none when unset. */
export function texts(value: unknown, count: number, max: number) {
  if (value === undefined) return []
  if (!Array.isArray(value) || value.length > count) return undefined
  return value.every((v) => isText(v, max)) ? value : undefined
}

/** An https URL, or null: undefined if neither. */
export function coverUrl(value: unknown) {
  const text = optional(value, 2000)
  if (text === undefined || text === null) return text
  try {
    return new URL(text).protocol === 'https:' ? text : undefined
  } catch {
    return undefined
  }
}
