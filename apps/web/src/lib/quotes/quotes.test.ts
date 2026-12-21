import { describe, expect, it } from 'vitest'

import {
  draftOf,
  fieldsOfDraft,
  savable,
} from '#/components/quotes/quote-draft'
import { memoryStore } from '../sealed-records/memory-store.testing'
import { RecordRefused } from '../sealed-records/record-refused'
import { quoteFieldsOf, urlOf } from './quote-fields'
import { quoteMatches } from './quote-search'
import type { QUOTE_KIND, QuoteFields } from './quote-types'
import { QuotesTampered } from './quotes-tampered'
import { createSealedQuotes } from './sealed-quotes'

// The 名言集 quotes over an in-memory store with the encrypted store's
// versioning.

function quotesOver(memory = memoryStore<typeof QUOTE_KIND>()) {
  let clock = Date.parse('2026-12-21T09:00:00Z')
  const quotes = createSealedQuotes({
    store: memory.store,
    audienceId: 'a',
    now: () => clock,
  })
  return {
    memory,
    quotes,
    tick: () => {
      clock += 1000
    },
  }
}

const one: QuoteFields = {
  lines: [{ speaker: 'セネカ', text: '人生は短いのではない。' }],
  source: {
    title: '人生の短さについて',
    author: 'セネカ',
    url: '',
    bookId: 'book-1',
  },
  where: 'p.12',
}

const dialogue: QuoteFields = {
  lines: [
    { speaker: 'A', text: 'なぜ書くの？' },
    { speaker: 'B', text: '忘れるから。' },
  ],
  source: {
    title: 'ある対談',
    author: '',
    url: 'https://www.youtube.com/watch?v=x',
    bookId: null,
  },
  where: '12:34',
}

describe('the 名言集 quotes', () => {
  it('keeps quotes and dialogues, newest first, and once for the same id', async () => {
    const { quotes, tick } = quotesOver()
    const first = await quotes.add('q1', one)
    expect(first).toMatchObject({ id: 'q1', ...one })
    tick()
    await quotes.add('q2', dialogue)
    // Sent again after its answer was lost: the same quote.
    expect(
      await quotes.add('q2', { ...dialogue, where: '0:00' }),
    ).toMatchObject({ where: '12:34' })
    expect((await quotes.list()).map((q) => q.id)).toEqual(['q2', 'q1'])
  })

  it('rewrites and deletes, unless the quote changed elsewhere', async () => {
    const { quotes, tick } = quotesOver()
    const seen = await quotes.add('q1', one)
    tick()
    const edited = await quotes.update(seen, { ...one, where: 'p.13' })
    expect(edited.where).toBe('p.13')
    await expect(quotes.update(seen, one)).rejects.toThrow(
      '別の画面で名言が変わりました',
    )
    await expect(quotes.remove(seen)).rejects.toBeInstanceOf(RecordRefused)
    await quotes.remove(edited)
    expect(await quotes.list()).toEqual([])
    await expect(quotes.remove(edited)).rejects.toThrow('見つかりません')
  })

  it('refuses what a quote does not hold', async () => {
    const { quotes } = quotesOver()
    for (const fields of [
      { ...one, lines: [] },
      { ...one, lines: [{ speaker: 'A', text: '   ' }] },
      { ...one, source: { ...one.source, url: 'javascript:alert(1)' } },
      { ...one, source: { ...one.source, url: 'not a url' } },
      { ...one, source: { ...one.source, bookId: '' } },
      { ...one, where: 'x'.repeat(201) },
      { ...one, lines: Array.from({ length: 51 }, () => one.lines[0]) },
    ])
      await expect(quotes.add('q', fields)).rejects.toBeInstanceOf(
        RecordRefused,
      )
    // Lines keep their own breaks; the other fields are trimmed.
    expect(
      quoteFieldsOf({
        ...one,
        lines: [{ speaker: ' A ', text: ' 一行目\n二行目 ' }],
        where: ' p.1 ',
      }),
    ).toMatchObject({
      lines: [{ speaker: 'A', text: ' 一行目\n二行目 ' }],
      where: 'p.1',
    })
  })

  it('refuses quotes that do not match their signed index', async () => {
    const { quotes, memory } = quotesOver()
    memory.tamper({ missing: ['x'], mismatched: [], unlisted: [] })
    await expect(quotes.list()).rejects.toBeInstanceOf(QuotesTampered)
  })
})

describe('the source URL', () => {
  it('is empty, or a whole http(s) address', () => {
    expect(urlOf('')).toBe('')
    expect(urlOf(' https://example.com/a ')).toBe('https://example.com/a')
    for (const url of ['https://', 'https://exa mple.com', 'ftp://x', 'x'])
      expect(urlOf(url), url).toBeUndefined()
  })
})

describe('the quote form', () => {
  it('leaves out wholly empty lines, and needs words in each kept one', () => {
    const draft = draftOf()
    expect(savable(draft)).toBe(false)
    draft.lines[0].text = '言葉'
    draft.lines.push({ key: 'k', speaker: ' ', text: '' })
    expect(savable(draft)).toBe(true)
    expect(fieldsOfDraft(draft).lines).toEqual([{ speaker: '', text: '言葉' }])
    draft.lines.push({ key: 'k2', speaker: 'B', text: '' })
    expect(savable(draft)).toBe(false)
    // Within each field's rules, as the quotes keep them.
    draft.lines = [{ key: 'k', speaker: '', text: 'あ'.repeat(2001) }]
    expect(savable(draft)).toBe(false)
    draft.lines[0].text = 'あ'.repeat(2000)
    expect(savable(draft)).toBe(true)
    draft.url = 'javascript:alert(1)'
    expect(savable(draft)).toBe(false)
  })
})

describe('finding quotes', () => {
  it('needs every word, in the lines, speakers or source', async () => {
    const quote = await quotesOver().quotes.add('q', dialogue)
    expect(quoteMatches(quote, '')).toBe(true)
    expect(quoteMatches(quote, '忘れる 対談')).toBe(true)
    expect(quoteMatches(quote, 'b 12:34')).toBe(true)
    expect(quoteMatches(quote, '忘れる セネカ')).toBe(false)
  })
})
