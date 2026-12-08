/** The longest display name and self-introduction, in characters. */
export const maxNameLength = 40
export const maxBioLength = 400

/** Trims, folds line breaks to `\n` and drops control characters. */
export function cleanText(value: unknown, keepLines: boolean) {
  if (typeof value !== 'string') return undefined
  const text = value
    .replace(/\r\n?/g, '\n')
    .replace(keepLines ? /[^\P{Cc}\n]/gu : /\p{Cc}/gu, '')
    .trim()
  return keepLines ? text.replace(/\n{3,}/g, '\n\n') : text
}
