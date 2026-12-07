import type { ListedBook } from '../library-cache'
import type { PriceState } from './options'

export function priceState(
  copy: Pick<ListedBook['copies'][number], 'purchasePrice' | 'priceStatus'>,
): PriceState {
  if (copy.priceStatus) return copy.priceStatus
  return copy.purchasePrice == null ? 'unpriced' : 'priced'
}
