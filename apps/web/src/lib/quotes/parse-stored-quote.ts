import { quoteFieldsOf } from './quote-fields'
import type { StoredQuote } from './quote-types'
import { QuotesTampered } from './quotes-tampered'

/** One stored quote, refused when it is not one this page wrote. */
export function parseStoredQuote(json: string): StoredQuote {
  const value = JSON.parse(json) as Partial<StoredQuote>
  const fields = quoteFieldsOf(value)
  if (
    value.schema !== 1 ||
    !fields ||
    typeof value.createdAt !== 'number' ||
    typeof value.updatedAt !== 'number'
  )
    throw new QuotesTampered('a stored quote is not readable')
  return {
    schema: 1,
    ...fields,
    createdAt: value.createdAt,
    updatedAt: value.updatedAt,
  }
}
