import { useMemo } from 'react'
import {
  bookGenreLabels,
  bookGenres,
  readingStatusLabels,
  readingStatuses,
} from '../../../../shared/book-classification'
import { bookLocations } from '#/lib/book-list/book-places'
import {
  acquisitionConditionLabels,
  acquisitionConditions,
  priceStates,
  coverStates,
  amazonLinkStates,
} from '#/lib/book-list/options'
import type { AmazonLinkState } from '../../../../shared/amazon-url'
import type { BookListView } from '#/lib/book-list/book-list-view'
import type {
  AcquisitionCondition,
  PriceState,
  CoverState,
} from '#/lib/book-list/options'
import type { ListedBook } from '#/lib/library-cache'
import { CheckGroup } from '#/components/book-list/check-group'
import { RatingFilter } from '#/components/book-list/rating-filter'
import { SearchableCheckGroup } from '#/components/book-list/searchable-check-group'

import { textOf } from '#/lib/text/text'
import bookListText from '#/text/book-list.gen'

const say = textOf(bookListText)
const noLocation = '\u0000none'

/** How many times each name appears, in Japanese order. */
function countBy(names: (string | null | undefined)[]) {
  const counts = new Map<string, number>()
  for (const name of names)
    if (name) counts.set(name, (counts.get(name) ?? 0) + 1)
  return [...counts.entries()].sort(([a], [b]) => a.localeCompare(b, 'ja'))
}

export function FilterFields({
  books,
  view,
  shared,
  onChange,
}: {
  books: ListedBook[]
  view: BookListView
  shared: boolean
  onChange: (patch: Partial<BookListView>) => void
}) {
  const locations = useMemo(
    () =>
      [...new Set(books.flatMap(bookLocations))].sort((a, b) =>
        a.localeCompare(b, 'ja'),
      ),
    [books],
  )
  const series = useMemo(
    () => countBy(books.map((book) => book.seriesName)),
    [books],
  )
  const labels = useMemo(
    () => countBy(books.map((book) => book.label)),
    [books],
  )
  const publishers = useMemo(
    () => countBy(books.map((book) => book.publisher)),
    [books],
  )
  const authors = useMemo(
    () =>
      countBy(
        books.flatMap((book) => [
          ...new Set(book.authors.map((author) => author.name)),
        ]),
      ),
    [books],
  )
  const empty = <T,>(values: T[]) => (values.length ? values : undefined)

  return (
    <>
      <div className="grid gap-5 sm:grid-cols-2">
        <CheckGroup
          legend={say('describe-conditions.add')}
          options={readingStatuses.map((value) => ({
            value,
            label: readingStatusLabels[value],
          }))}
          selected={view.status ?? []}
          onChange={(values) =>
            onChange({
              status: empty(values as (typeof readingStatuses)[number][]),
            })
          }
        />
        <CheckGroup
          legend={say('column-specs.label-7')}
          options={bookGenres.map((value) => ({
            value,
            label: bookGenreLabels[value],
          }))}
          selected={view.genre ?? []}
          onChange={(values) =>
            onChange({ genre: empty(values as (typeof bookGenres)[number][]) })
          }
        />
        {!shared && (
          <CheckGroup
            legend={say('column-specs.label-9')}
            options={[
              ...locations.map((value) => ({ value, label: value })),
              { value: noLocation, label: say('filter-fields.label') },
            ]}
            selected={[
              ...(view.location ?? []),
              ...(view.unplaced ? [noLocation] : []),
            ]}
            onChange={(values) =>
              onChange({
                location: empty(values.filter((value) => value !== noLocation)),
                unplaced: values.includes(noLocation) || undefined,
              })
            }
          />
        )}
        <SearchableCheckGroup
          legend={say('describe-conditions.add-3')}
          counts={series}
          selected={view.series ?? []}
          onChange={(values) => onChange({ series: empty(values) })}
        />
        <SearchableCheckGroup
          legend={say('column-specs.label-2')}
          counts={labels}
          selected={view.label ?? []}
          onChange={(values) => onChange({ label: empty(values) })}
        />
        <SearchableCheckGroup
          legend={say('column-specs.label-4')}
          counts={publishers}
          selected={view.publisher ?? []}
          onChange={(values) => onChange({ publisher: empty(values) })}
        />
        <SearchableCheckGroup
          legend={say('column-specs.label-3')}
          counts={authors}
          selected={view.author ?? []}
          onChange={(values) => onChange({ author: empty(values) })}
        />
        <RatingFilter view={view} onChange={onChange} />
        {!shared && (
          <>
            <CheckGroup
              legend={say('describe-conditions.add-4')}
              options={acquisitionConditions.map((value) => ({
                value,
                label: acquisitionConditionLabels[value],
              }))}
              selected={view.condition ?? []}
              onChange={(values) =>
                onChange({ condition: empty(values as AcquisitionCondition[]) })
              }
            />
            <CheckGroup
              legend={say('describe-conditions.add-5')}
              options={Object.entries(priceStates).map(([value, label]) => ({
                value,
                label,
              }))}
              selected={view.price ?? []}
              onChange={(values) =>
                onChange({ price: empty(values as PriceState[]) })
              }
            />
            <CheckGroup
              legend={say('describe-conditions.add-7')}
              options={Object.entries(amazonLinkStates).map(
                ([value, label]) => ({
                  value,
                  label,
                }),
              )}
              selected={view.amazon ?? []}
              onChange={(values) =>
                onChange({ amazon: empty(values as AmazonLinkState[]) })
              }
            />
            <CheckGroup
              legend={say('describe-conditions.add-6')}
              options={Object.entries(coverStates).map(([value, label]) => ({
                value,
                label,
              }))}
              selected={view.cover ?? []}
              onChange={(values) =>
                onChange({ cover: empty(values as CoverState[]) })
              }
            />
          </>
        )}
      </div>
      {!shared && (
        <p className="mt-4 text-xs text-muted-foreground">
          {say('filter-fields.p')}
        </p>
      )}
    </>
  )
}
