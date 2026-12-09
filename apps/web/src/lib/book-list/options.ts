import type { ListedBook } from '../library-cache'

export const bookSorts = {
  series: 'シリーズ・巻順',
  unreadFirst: '積読を上に',
  readingFirst: '読書中を上に',
  rating: '評価が高い順',
  added: '登録が新しい順',
  updated: '更新が新しい順',
  title: 'タイトル順',
  published: '発売日が新しい順',
} as const
export type BookSort = keyof typeof bookSorts
export const defaultSort: BookSort = 'series'

/** Sorts by what only the owner has, left out of a shelf others see. */
export const ownerSorts = new Set<BookSort>(['updated'])

/** Cards, a text table, or a wall of large covers (書影). */
export type BookLayout = 'card' | 'table' | 'cover'
export const bookLayouts: readonly BookLayout[] = ['card', 'table', 'cover']

export type AcquisitionCondition =
  ListedBook['copies'][number]['acquisitionCondition']
export const acquisitionConditionLabels: Record<AcquisitionCondition, string> =
  {
    new: '新品',
    used: '中古',
    unknown: '不明',
  }
export const acquisitionConditions = Object.keys(
  acquisitionConditionLabels,
) as AcquisitionCondition[]

/**
 * 価格なし (a gift) and 価格不明 (forgotten) are settled answers; only
 * 未入力 is a price still to be filled in.
 */
export const priceStates = {
  priced: '入力済み',
  none: '価格なし',
  unknown: '価格不明',
  unpriced: '未入力',
} as const
export type PriceState = keyof typeof priceStates

/**
 * Whether a book's cover is a good one. A cover the user judged good is;
 * so is Amazon's, which is sharp. Any other (Google Books, openBD) is to be
 * checked by hand, like a missing one.
 */
export const coverStates = {
  good: '良い書影',
  check: '要確認',
  none: 'なし',
} as const
export type CoverState = keyof typeof coverStates

/** Whether the Amazon page is the ISBN's own (see `amazonLinkState`). */
export const amazonLinkStates = {
  isbn: 'ISBNの商品',
  other: '別の商品',
  none: 'なし',
} as const

/** Places offered for a book that is out of its usual place for now. */
export const temporaryPlaces = ['鞄の中', '車の中', 'トイレ', '寝室', '職場']
