import type { Quote, QuoteFields } from '#/lib/quotes/quote-types'

// What the quote form holds while it is written: lines keep a key of their
// own, so a line removed from the middle does not move the others' text.

export interface DraftLine {
  key: string
  speaker: string
  text: string
}

export interface QuoteDraft {
  lines: DraftLine[]
  title: string
  author: string
  url: string
  bookId: string | null
  where: string
}

export const blankLine = (speaker = ''): DraftLine => ({
  key: crypto.randomUUID(),
  speaker,
  text: '',
})

/** The form for a quote, or for a new one. */
export function draftOf(quote?: Quote): QuoteDraft {
  if (!quote)
    return {
      lines: [blankLine()],
      title: '',
      author: '',
      url: '',
      bookId: null,
      where: '',
    }
  return {
    lines: quote.lines.map((line) => ({ ...line, key: crypto.randomUUID() })),
    ...quote.source,
    where: quote.where,
  }
}

/** What the form keeps: a line left wholly empty is not kept. */
export function fieldsOfDraft(draft: QuoteDraft): QuoteFields {
  return {
    lines: draft.lines
      .filter((line) => line.speaker.trim() || line.text.trim())
      .map(({ speaker, text }) => ({ speaker: speaker.trim(), text })),
    source: {
      title: draft.title.trim(),
      author: draft.author.trim(),
      url: draft.url.trim(),
      bookId: draft.bookId,
    },
    where: draft.where.trim(),
  }
}

/** Something said in every kept line, and at least one line. */
export function savable(draft: QuoteDraft) {
  const { lines } = fieldsOfDraft(draft)
  return lines.length > 0 && lines.every((line) => line.text.trim())
}
