/** What a text comes to; a letter is one as people see it (👨‍👩‍👧, が). */
export function countText(text: string) {
  const letters = Array.from(
    new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(text),
    ({ segment }) => segment,
  )
  return {
    /** Spaces too, but not the ends of lines. */
    letters: letters.filter((letter) => !/^[\r\n]+$/.test(letter)).length,
    withoutSpaces: letters.filter((letter) => /\S/.test(letter)).length,
    lines: text ? text.split(/\r\n|\r|\n/).length : 0,
    bytes: new TextEncoder().encode(text).length,
  }
}
