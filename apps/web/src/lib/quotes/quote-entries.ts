import { SealedEntries } from '../sealed-records/sealed-entries'
import type { SealedChange } from '../sealed-records/sealed-entries'
import { parseStoredQuote } from './parse-stored-quote'
import { QUOTE_KIND } from './quote-types'
import type { QuotesStore, StoredQuote } from './quote-types'
import { QuotesTampered } from './quotes-tampered'

/** The quotes of one audience. */
export class QuoteEntries extends SealedEntries<
  StoredQuote,
  typeof QUOTE_KIND
> {
  constructor(store: QuotesStore, audienceId: string) {
    super(store, audienceId, {
      kinds: [QUOTE_KIND],
      parse: (json) => parseStoredQuote(json),
      tampered: () =>
        new QuotesTampered('the stored quotes do not match their signed index'),
    })
  }

  /** The newest quote first. */
  sorted() {
    return this.live().sort(
      ([a, x], [b, y]) =>
        y.value.createdAt - x.value.createdAt || (a < b ? 1 : -1),
    )
  }

  /** A quote written (or, without `value`, deleted) over `version`. */
  write(
    id: string,
    version: bigint,
    value?: StoredQuote,
  ): SealedChange<StoredQuote, typeof QUOTE_KIND> {
    return { id, kind: QUOTE_KIND, expectedVersion: version, value }
  }
}
