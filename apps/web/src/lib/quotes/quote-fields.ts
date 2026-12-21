import { quoteLimits } from './quote-types'
import type { QuoteFields, QuoteLine, QuoteSource } from './quote-types'

// A quote's fields, checked: undefined when one is not what a quote holds.
// The same rules read the stored quotes and the form's.

const length = (text: string) => [...text].length

/** A text of at most `max` characters; trimmed unless `keep` (lines kept). */
function textOf(value: unknown, max: number, keep = false) {
  if (typeof value !== 'string') return undefined
  const text = keep ? value : value.trim()
  return length(text) <= max ? text : undefined
}

/** An http(s) address or nothing, trimmed; undefined for anything else. */
export function urlOf(value: unknown) {
  const url = textOf(value, quoteLimits.url)
  if (url === undefined || url === '') return url
  try {
    const { protocol } = new URL(url)
    return protocol === 'https:' || protocol === 'http:' ? url : undefined
  } catch {
    return undefined
  }
}

function lineOf(value: unknown): QuoteLine | undefined {
  if (typeof value !== 'object' || value === null) return undefined
  const line = value as Partial<Record<keyof QuoteLine, unknown>>
  const speaker = textOf(line.speaker, quoteLimits.speaker)
  const text = textOf(line.text, quoteLimits.text, true)
  // Something said: a line of only spaces says nothing.
  if (speaker === undefined || text === undefined || !text.trim())
    return undefined
  return { speaker, text }
}

function sourceOf(value: unknown): QuoteSource | undefined {
  if (typeof value !== 'object' || value === null) return undefined
  const source = value as Partial<Record<keyof QuoteSource, unknown>>
  const title = textOf(source.title, quoteLimits.title)
  const author = textOf(source.author, quoteLimits.author)
  const url = urlOf(source.url)
  const bookId = source.bookId ?? null
  if (
    title === undefined ||
    author === undefined ||
    url === undefined ||
    (bookId !== null && (typeof bookId !== 'string' || !bookId))
  )
    return undefined
  return { title, author, url, bookId }
}

export function quoteFieldsOf(value: unknown): QuoteFields | undefined {
  if (typeof value !== 'object' || value === null) return undefined
  const given = value as Partial<Record<keyof QuoteFields, unknown>>
  if (
    !Array.isArray(given.lines) ||
    !given.lines.length ||
    given.lines.length > quoteLimits.lines
  )
    return undefined
  const lines = given.lines.map(lineOf)
  const source = sourceOf(given.source)
  const where = textOf(given.where, quoteLimits.where)
  if (lines.includes(undefined) || !source || where === undefined)
    return undefined
  return { lines: lines as QuoteLine[], source, where }
}
