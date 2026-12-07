import { useId, useMemo, useState } from 'react'
import {
  bookGenreLabels,
  bookGenres,
  readingStatusLabels,
  readingStatuses,
} from '../../../../shared/book-classification'
import { inputClassName } from '#/components/auth-card'
import { bookLocations } from '#/lib/book-list/book-places'
import {
  acquisitionConditionLabels,
  acquisitionConditions,
  priceStates,
  coverStates,
  amazonLinkStates,
} from '#/lib/book-list/options'
import type { AmazonLinkState } from '../../../../shared/book-metadata'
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
  const seriesFilterId = useId()
  const [seriesQuery, setSeriesQuery] = useState('')
  const locations = useMemo(
    () =>
      [...new Set(books.flatMap(bookLocations))].sort((a, b) =>
        a.localeCompare(b, 'ja'),
      ),
    [books],
  )
  const series = useMemo(() => {
    const counts = new Map<string, number>()
    for (const book of books)
      if (book.seriesName)
        counts.set(book.seriesName, (counts.get(book.seriesName) ?? 0) + 1)
    return [...counts.entries()].sort(([a], [b]) => a.localeCompare(b, 'ja'))
  }, [books])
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
  const seriesWords = seriesQuery.normalize('NFKC').toLowerCase().trim()
  const selectedSeries = view.series ?? []
  const listedSeries = series.filter(
    ([name]) =>
      selectedSeries.includes(name) ||
      !seriesWords ||
      name.normalize('NFKC').toLowerCase().includes(seriesWords),
  )
  const empty = <T,>(values: T[]) => (values.length ? values : undefined)

  return (
    <>
      <div className="grid gap-5 sm:grid-cols-2">
        <CheckGroup
          legend="読書状況"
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
          legend="ジャンル"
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
            legend="置き場所"
            options={[
              ...locations.map((value) => ({ value, label: value })),
              { value: noLocation, label: '場所が未設定' },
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
        <CheckGroup
          legend="シリーズ"
          options={listedSeries.map(([value, count]) => ({
            value,
            label: `${value}（${count}）`,
          }))}
          selected={selectedSeries}
          onChange={(values) => onChange({ series: empty(values) })}
        >
          <label className="mt-2 block" htmlFor={seriesFilterId}>
            <span className="sr-only">シリーズを探す</span>
            <input
              className={inputClassName}
              id={seriesFilterId}
              placeholder="シリーズを探す"
              type="search"
              value={seriesQuery}
              onChange={(event) => setSeriesQuery(event.target.value)}
            />
          </label>
        </CheckGroup>
        <SearchableCheckGroup
          legend="レーベル"
          counts={labels}
          selected={view.label ?? []}
          onChange={(values) => onChange({ label: empty(values) })}
        />
        <SearchableCheckGroup
          legend="出版社"
          counts={publishers}
          selected={view.publisher ?? []}
          onChange={(values) => onChange({ publisher: empty(values) })}
        />
        <SearchableCheckGroup
          legend="著者"
          counts={authors}
          selected={view.author ?? []}
          onChange={(values) => onChange({ author: empty(values) })}
        />
        <RatingFilter view={view} onChange={onChange} />
        {!shared && (
          <>
            <CheckGroup
              legend="購入時の状態"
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
              legend="購入価格"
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
              legend="Amazon販売ページ"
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
              legend="書影"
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
          「購入時の状態」と「購入価格」は1冊ずつ見ます。「新品」と「未入力」を選ぶと、新品で価格が未入力の本が出ます。
          「書影」で「要確認」と「なし」を選ぶと、表紙画像を見直したい本が出ます。「Amazon販売ページ」の「別の商品」は、ISBNとは別の商品（Kindle版など）のページにつながっている本です。Amazonの書影と、本の詳細で「良い書影」にしたものが「良い書影」です。
        </p>
      )}
    </>
  )
}
