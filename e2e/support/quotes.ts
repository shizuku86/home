import { createSealedQuotes } from '../../apps/web/src/lib/quotes/sealed-quotes'
import type { Owner } from './owner'

/**
 * The owner's encrypted 名言集 quotes, opened in the test with their keys:
 * to put quotes in before the page opens, and to read what it saved.
 */
export async function quotesOf(owner: Owner) {
  const audienceId = await owner.space('quotes')
  return createSealedQuotes({ store: owner.store, audienceId })
}
