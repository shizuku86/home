/**
 * The text sizes the new UI offers, smallest first, each by the size of
 * the body text (Twitter's is 15px). The standard one is a step under it.
 */
export const textSizes = {
  small: 13,
  standard: 14,
  large: 15,
  larger: 17,
} as const

export type TextSize = keyof typeof textSizes

export const standardTextSize: TextSize = 'standard'

/** A stored value read back: a size offered, or the standard one. */
export function parseTextSize(value: unknown): TextSize {
  return typeof value === 'string' && Object.hasOwn(textSizes, value)
    ? (value as TextSize)
    : standardTextSize
}

/** What every text size is multiplied by (`--n-text-scale`). */
export function textScale(size: TextSize) {
  return textSizes[size] / 15
}
