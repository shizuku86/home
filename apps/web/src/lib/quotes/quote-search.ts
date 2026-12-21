import type { Quote } from './quote-types'

/**
 * Whether a quote has every word of `query` (split at spaces) in its
 * words, speakers or source; case is not looked at.
 */
export function quoteMatches(quote: Quote, query: string) {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean)
  if (!words.length) return true
  const haystack = [
    ...quote.lines.flatMap((line) => [line.speaker, line.text]),
    quote.source.title,
    quote.source.author,
    quote.where,
  ]
    .join('\n')
    .toLowerCase()
  return words.every((word) => haystack.includes(word))
}
