// The 名言集 quotes in encrypted storage: one item per quote, of kind
// `quote`, in an audience only its collector reads (docs/quotes.md).

import { isoOf, nextUpdated } from '../sealed-records/record-times'
import { RecordRefused, refusedPlan } from '../sealed-records/record-refused'
import { textOf } from '../text/text'
import quotesText from '../../text/quotes.gen'
import { QuoteEntries } from './quote-entries'
import { quoteFieldsOf } from './quote-fields'
import type { Quote, QuotesStore, StoredQuote } from './quote-types'

export interface SealedQuotesDeps {
  store: QuotesStore
  audienceId: string
  now?: () => number
}

const say = textOf(quotesText)

const quoteOf = (id: string, q: StoredQuote): Quote => ({
  id,
  lines: q.lines,
  source: q.source,
  where: q.where,
  createdAt: isoOf(q.createdAt),
  updatedAt: isoOf(q.updatedAt),
})

/** The fields given, checked; refused with what to fix. */
function fieldsOf(input: unknown) {
  const fields = quoteFieldsOf(input)
  if (!fields) throw new RecordRefused(say('refused.invalid'))
  return fields
}

export function createSealedQuotes(deps: SealedQuotesDeps) {
  const now = deps.now ?? (() => Date.now())
  const entries = new QuoteEntries(deps.store, deps.audienceId)

  /** Every quote, the newest first. */
  async function list(): Promise<Quote[]> {
    await entries.refresh()
    return entries.sorted().map(([id, e]) => quoteOf(id, e.value))
  }

  /**
   * Keeps a new quote. Sent again with the same `id` (its answer was
   * lost), it is the quote already kept: nothing is written twice.
   */
  async function add(id: string, input: unknown): Promise<Quote> {
    const fields = fieldsOf(input)
    await entries.refresh()
    return entries.change(() => {
      const written = entries.get(id)
      if (written)
        return { changes: [], result: () => quoteOf(id, written.value) }
      const at = now()
      const next: StoredQuote = {
        schema: 1,
        ...fields,
        createdAt: at,
        updatedAt: at,
      }
      return {
        changes: [entries.write(id, 0n, next)],
        result: () => quoteOf(id, next),
      }
    })
  }

  /** Rewrites a quote, unless it changed since `seen` was read. */
  async function update(seen: Quote, input: unknown): Promise<Quote> {
    const fields = fieldsOf(input)
    await entries.refresh()
    return entries.change(() => {
      const entry = entries.get(seen.id)
      if (!entry) return refusedPlan(say('refused.not-found'))
      if (isoOf(entry.value.updatedAt) !== seen.updatedAt)
        return refusedPlan(say('refused.changed'))
      const next: StoredQuote = {
        ...entry.value,
        ...fields,
        updatedAt: nextUpdated(now(), entry.value.updatedAt),
      }
      return {
        changes: [entries.write(seen.id, entry.version, next)],
        result: () => quoteOf(seen.id, next),
      }
    })
  }

  /** Deletes a quote, unless it changed since `seen` was read. */
  async function remove(seen: Quote): Promise<void> {
    await entries.refresh()
    return entries.change(() => {
      const entry = entries.get(seen.id)
      if (!entry) return refusedPlan(say('refused.not-found'))
      if (isoOf(entry.value.updatedAt) !== seen.updatedAt)
        return refusedPlan(say('refused.changed'))
      return {
        changes: [entries.write(seen.id, entry.version)],
        result: () => undefined,
      }
    })
  }

  return { list, add, update, remove }
}

export type SealedQuotes = ReturnType<typeof createSealedQuotes>
