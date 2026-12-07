import {
  issueDate,
  issueLabel,
  magazineKey,
} from '../../../shared/magazine-code'
import type { ReadingStatus } from '../../../shared/book-classification'

import { priceValue } from '#/components/price-input'
import type { PriceDraft } from '#/components/price-input'
import type { ListedBook } from '#/lib/library-cache'

// The form of the magazine page (routes/library_.magazines.tsx): one issue
// being registered, and the request it makes.

export interface IssueDraft {
  jan: string | null
  code: string
  year: string
  issue: string
  week: number | null
  extra: boolean
  name: string
  /** The 号 as shown; follows the year and month until typed in. */
  label: string
  labelTyped: boolean
  publisher: string
  /** The price before tax, from the add-on or typed. */
  listPrice: string
  readingStatus: ReadingStatus
  locationName: string
  acquisitionCondition: 'unknown' | 'new' | 'used'
  price: PriceDraft
  /** Whether the name came from an issue registered before. */
  fromEarlier: boolean
}

/** A form with nothing read yet: this month's issue. */
export function blankIssue(today = new Date()): IssueDraft {
  return {
    jan: null,
    code: '',
    year: String(today.getFullYear()),
    issue: String(today.getMonth() + 1),
    week: null,
    extra: false,
    name: '',
    label: '',
    labelTyped: false,
    publisher: '',
    listPrice: '',
    readingStatus: 'unread',
    locationName: '',
    acquisitionCondition: 'new',
    price: { kind: 'amount', text: '' },
    fromEarlier: false,
  }
}

/** The year and issue as numbers, when they are whole and in range. */
export function numbersOf(draft: IssueDraft) {
  const year = Number(draft.year)
  const issue = Number(draft.issue)
  return Number.isInteger(year) &&
    year >= 1900 &&
    year <= 2099 &&
    Number.isInteger(issue) &&
    issue >= 0 &&
    issue <= 99
    ? { year, issue }
    : null
}

/** The 号 the year and month make, unless the user typed one. */
export function withLabel(draft: IssueDraft): IssueDraft {
  if (draft.labelTyped) return draft
  const numbers = numbersOf(draft)
  return {
    ...draft,
    label: numbers
      ? issueLabel({ ...numbers, week: draft.week, extra: draft.extra })
      : '',
  }
}

/** The latest issue registered of the same magazine. */
export function earlierIssue(magazines: ListedBook[], code: string) {
  const key = magazineKey(code)
  return magazines
    .filter((book) => book.magazine && magazineKey(book.magazine.code) === key)
    .sort((a, b) => (a.createdAt ?? '').localeCompare(b.createdAt ?? ''))
    .at(-1)
}

/** A price before tax read or typed: also the new copy's price, unless set. */
export function withListPrice(
  current: IssueDraft,
  price: number | null,
): IssueDraft {
  const text = price === null ? '' : String(price)
  return {
    ...current,
    listPrice: text,
    price:
      current.price.text || current.acquisitionCondition !== 'new'
        ? current.price
        : { kind: 'amount', text },
  }
}

/** What the books API is sent for the issue. */
export function issueRequest(
  draft: IssueDraft,
  numbers: { year: number; issue: number },
) {
  const name = draft.name.trim()
  const label = draft.label.trim()
  const listPrice = draft.listPrice.trim() ? Number(draft.listPrice) : null
  return {
    magazine: {
      code: draft.code,
      jan: draft.jan,
      ...numbers,
      week: draft.week,
      extra: draft.extra,
    },
    title: label ? `${name} ${label}` : name,
    seriesName: name,
    volumeNumber: label || null,
    publisher: draft.publisher.trim() || null,
    publishedDate: issueDate(numbers),
    listPriceExTax:
      listPrice !== null && Number.isInteger(listPrice) && listPrice >= 0
        ? listPrice
        : null,
    readingStatus: draft.readingStatus,
    locationName: draft.locationName.trim() || null,
    copies: [
      {
        format: 'paper',
        quantity: 1,
        status: 'owned',
        acquisitionCondition: draft.acquisitionCondition,
        purchasePrice: priceValue(draft.price),
      },
    ],
  }
}
