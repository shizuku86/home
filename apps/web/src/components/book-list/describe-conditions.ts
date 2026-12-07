import {
  bookGenreLabels,
  readingStatusLabels,
} from '../../../../shared/book-classification'
import {
  acquisitionConditionLabels,
  priceStates,
  coverStates,
  amazonLinkStates,
} from '#/lib/book-list/options'
import type { BookListView } from '#/lib/book-list/book-list-view'

/** The filters in words: `読書状況：積読・読書中`, one entry per kind. */
export function describeConditions(view: BookListView, query: string) {
  const parts: string[] = []
  const add = (name: string, values: readonly string[] | undefined) => {
    if (values?.length) parts.push(`${name}「${values.join('、')}」`)
  }
  const words = query.trim()
  if (words) parts.push(`検索「${words}」`)
  add(
    '読書状況',
    view.status?.map((status) => readingStatusLabels[status]),
  )
  add(
    'ジャンル',
    view.genre?.map((genre) => bookGenreLabels[genre]),
  )
  add('置き場所', [
    ...(view.location ?? []),
    ...(view.unplaced ? ['未設定'] : []),
  ])
  add('シリーズ', view.series)
  add('レーベル', view.label)
  add('出版社', view.publisher)
  add('著者', view.author)
  if (view.ratingMin != null || view.ratingMax != null || view.unrated) {
    const range =
      view.ratingMin != null || view.ratingMax != null
        ? `${view.ratingMin?.toFixed(1) ?? ''}〜${view.ratingMax?.toFixed(1) ?? ''}`
        : null
    add(
      '評価',
      [range, view.unrated ? '未評価' : null].filter(
        (value): value is string => !!value,
      ),
    )
  }
  add(
    '購入時の状態',
    view.condition?.map((condition) => acquisitionConditionLabels[condition]),
  )
  add(
    '購入価格',
    view.price?.map((price) => priceStates[price]),
  )
  add(
    '書影',
    view.cover?.map((cover) => coverStates[cover]),
  )
  add(
    'Amazon販売ページ',
    view.amazon?.map((state) => amazonLinkStates[state]),
  )
  return parts
}
