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

import { textOf } from '#/lib/text/text'
import bookListText from '#/text/book-list.gen'

const say = textOf(bookListText)
/** The filters in words: `読書状況：積読・読書中`, one entry per kind. */
export function describeConditions(view: BookListView, query: string) {
  const parts: string[] = []
  const add = (name: string, values: readonly string[] | undefined) => {
    if (values?.length)
      parts.push(
        say('describe-conditions.push', {
          name,
          join: values.join(say('column-specs.join')),
        }),
      )
  }
  const words = query.trim()
  if (words) parts.push(say('describe-conditions.push-2', { words }))
  add(
    say('describe-conditions.add'),
    view.status?.map((status) => readingStatusLabels[status]),
  )
  add(
    say('column-specs.label-7'),
    view.genre?.map((genre) => bookGenreLabels[genre]),
  )
  add(say('column-specs.label-9'), [
    ...(view.location ?? []),
    ...(view.unplaced ? [say('describe-conditions.add-2')] : []),
  ])
  add(say('describe-conditions.add-3'), view.series)
  add(say('column-specs.label-2'), view.label)
  add(say('column-specs.label-4'), view.publisher)
  add(say('column-specs.label-3'), view.author)
  if (view.ratingMin != null || view.ratingMax != null || view.unrated) {
    const range =
      view.ratingMin != null || view.ratingMax != null
        ? say('describe-conditions.range', {
            value: view.ratingMin?.toFixed(1) ?? '',
            value2: view.ratingMax?.toFixed(1) ?? '',
          })
        : null
    add(
      say('column-specs.label-8'),
      [range, view.unrated ? say('describe-conditions.filter') : null].filter(
        (value): value is string => !!value,
      ),
    )
  }
  add(
    say('describe-conditions.add-4'),
    view.condition?.map((condition) => acquisitionConditionLabels[condition]),
  )
  add(
    say('describe-conditions.add-5'),
    view.price?.map((price) => priceStates[price]),
  )
  add(
    say('describe-conditions.add-6'),
    view.cover?.map((cover) => coverStates[cover]),
  )
  add(
    say('describe-conditions.add-7'),
    view.amazon?.map((state) => amazonLinkStates[state]),
  )
  return parts
}
