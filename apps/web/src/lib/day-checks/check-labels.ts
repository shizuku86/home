/** The longest name of a checked item (a step, a chore), in characters. */
export const LONGEST_LABEL = 40

/** An item's name, trimmed; undefined when empty or too long. */
export function labelOf(value: unknown) {
  if (typeof value !== 'string') return undefined
  const label = value.trim()
  return label && [...label].length <= LONGEST_LABEL ? label : undefined
}

/** An item's ID as stored: letters, digits, `_` and `-`, up to 64. */
export const checkIdOf = (value: unknown) =>
  typeof value === 'string' && /^[A-Za-z0-9_-]{1,64}$/.test(value)
    ? value
    : undefined
