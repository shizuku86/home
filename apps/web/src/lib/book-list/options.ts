import type { ListedBook } from '../library-cache'

import { textOf } from '../text/text'
import bookListText from '../../text/book-list.gen'

const say = textOf(bookListText)
export type AcquisitionCondition =
  ListedBook['copies'][number]['acquisitionCondition']
export const acquisitionConditionLabels: Record<AcquisitionCondition, string> =
  {
    get new() {
      return say('options.new')
    },
    get used() {
      return say('options.used')
    },
    get unknown() {
      return say('options.unknown')
    },
  }
export const acquisitionConditions = Object.keys(
  acquisitionConditionLabels,
) as AcquisitionCondition[]

/**
 * 価格なし (a gift) and 価格不明 (forgotten) are settled answers; only
 * 未入力 is a price still to be filled in.
 */
export const priceStates = {
  get priced() {
    return say('options.priced')
  },
  get none() {
    return say('options.none')
  },
  get unknown() {
    return say('options.unknown-2')
  },
  get unpriced() {
    return say('options.unpriced')
  },
} as const
export type PriceState = keyof typeof priceStates

/**
 * Whether a book's cover is a good one. A cover the user judged good is;
 * so is Amazon's, which is sharp. Any other (Google Books, openBD) is to be
 * checked by hand, like a missing one.
 */
export const coverStates = {
  get good() {
    return say('options.good')
  },
  get check() {
    return say('options.check')
  },
  get none() {
    return say('options.none-2')
  },
} as const
export type CoverState = keyof typeof coverStates

/** Whether the Amazon page is the ISBN's own (see `amazonLinkState`). */
export const amazonLinkStates = {
  get isbn() {
    return say('options.isbn')
  },
  get other() {
    return say('options.other')
  },
  get none() {
    return say('options.none-2')
  },
} as const

/** Places offered for a book that is out of its usual place for now. */
export const temporaryPlaces = () => say('options.temporary-places').split(',')
