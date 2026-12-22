import { useMemo } from 'react'
import { ArrowDownUp, Check, ListFilter, Plus, Search } from 'lucide-react'

import {
  bookGenreLabels,
  bookGenres,
  readingStatusLabels,
  readingStatuses,
} from '../../../../shared/book-classification'
import { bookSorts } from '../../../../shared/book-sorts'
import type { BookSort } from '../../../../shared/book-sorts'
import type { BookGrouping } from '../../../../shared/list-view'
import type { useSearchQuery } from '#/components/book-list/use-search-query'
import { bookLocations } from '#/lib/book-list/book-places'
import type { BookListView } from '#/lib/book-list/book-list-view'
import {
  acquisitionConditionLabels,
  acquisitionConditions,
  amazonLinkStates,
  coverStates,
  priceStates,
} from '#/lib/book-list/options'
import type { ListedBook } from '#/lib/library-cache'
import { cn } from '#/lib/utils'
import { newButtonLook } from '../new-button-look'
import { NewDialog } from '../new-dialog'
import { NewChoice } from '../new-choice'
import { newFieldLook } from '../new-field-look'
import { NewCheckGroup, NewNameChecks, NewRatingRange } from './library-checks'

import { textOf } from '#/lib/text/text'
import newLibraryText from '#/text/new-library.gen'

const say = textOf(newLibraryText)
const noLocation = '\u0000none'

/** The search box, at the right of the line with the page's name. */
export function LibrarySearch({
  input,
  className,
}: {
  input: ReturnType<typeof useSearchQuery>['input']
  className?: string
}) {
  return (
    <div role="search" className={className}>
      <label className="relative block">
        <span className="sr-only">{say('search')}</span>
        <Search
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 left-4 size-4 -translate-y-1/2 text-n-muted"
        />
        <input
          type="search"
          placeholder={say('search-placeholder')}
          className={cn(
            newFieldLook,
            'h-9 w-full rounded-full border-transparent bg-n-surface pl-10 text-n-sm focus:bg-n-bg',
          )}
          {...input}
        />
      </label>
    </div>
  )
}

/**
 * 本を登録: opens the window to add a book. At the top of the right
 * column; narrower, at the left of the buttons over the covers.
 */
export function LibraryRegister({
  className,
  onOpen,
}: {
  className?: string
  onOpen: () => void
}) {
  return (
    <button
      type="button"
      aria-haspopup="dialog"
      className={newButtonLook('primary', cn('gap-1.5', className))}
      onClick={onOpen}
    >
      <Plus aria-hidden="true" className="size-4" />
      {say('register')}
    </button>
  )
}

/**
 * The buttons at the top right of the middle, each opening its own
 * window; the filters in force, if any, are always written under them,
 * with the way to clear them all.
 */
export function LibraryToolbar({
  total,
  shown,
  filterCount,
  sort,
  group,
  layout,
  conditions,
  onRegister,
  onGroup,
  onLayout,
  onFilters,
  onSort,
  onClear,
}: {
  total: number
  shown: number
  filterCount: number
  sort: BookSort
  group: BookGrouping
  layout: 'cover' | 'table'
  conditions: string[]
  onRegister: () => void
  onGroup: (group: BookGrouping) => void
  onLayout: (layout: 'cover' | 'table') => void
  onFilters: () => void
  onSort: () => void
  onClear: () => void
}) {
  return (
    <div className="border-b border-n-line px-4 py-2">
      <div className="flex flex-wrap items-center gap-2">
        <LibraryRegister
          className="h-9 px-4 text-n-sm lg:hidden"
          onOpen={onRegister}
        />
        {/* Each series once, or every book: at the left of the line. */}
        <NewChoice
          legend={say('group')}
          legendHidden
          options={[
            { value: 'series', label: say('group.series') },
            { value: 'book', label: say('group.book') },
          ]}
          value={group}
          onChange={onGroup}
        />
        <NewChoice
          legend={say('layout')}
          legendHidden
          className="ml-auto"
          options={[
            { value: 'cover', label: say('layout.cover') },
            { value: 'table', label: say('layout.table') },
          ]}
          value={layout}
          onChange={onLayout}
        />
        <button
          type="button"
          aria-haspopup="dialog"
          aria-label={
            filterCount
              ? say('filter-count', { count: filterCount })
              : undefined
          }
          className={newButtonLook('secondary', 'h-9 gap-1.5 px-4 text-n-sm')}
          onClick={onFilters}
        >
          <ListFilter aria-hidden="true" className="size-4" />
          {say('filter')}
          {filterCount > 0 && (
            <span
              aria-hidden="true"
              className="min-w-5 rounded-full bg-n-ink px-1.5 text-n-xs text-n-bg tabular-nums"
            >
              {filterCount}
            </span>
          )}
        </button>
        <button
          type="button"
          aria-haspopup="dialog"
          // On a phone, the order's name is left out of sight, not of the name.
          aria-label={say('sort-current', { sort: bookSorts[sort] })}
          className={newButtonLook('secondary', 'h-9 gap-1.5 px-4 text-n-sm')}
          onClick={onSort}
        >
          <ArrowDownUp aria-hidden="true" className="size-4" />
          <span aria-hidden="true">
            {say('sort')}
            <span className="hidden sm:inline">
              {say('sort-name', { sort: bookSorts[sort] })}
            </span>
          </span>
        </button>
      </div>
      {conditions.length > 0 && (
        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-n-sm">
          <span className="font-bold tabular-nums">
            {say('shown', {
              total: total.toLocaleString(),
              shown: shown.toLocaleString(),
            })}
          </span>
          <span className="min-w-0 text-n-muted">{conditions.join(' / ')}</span>
          <button
            type="button"
            className="text-n-accent hover:underline"
            onClick={onClear}
          >
            {say('clear')}
          </button>
        </div>
      )}
    </div>
  )
}

/** How many times each name appears, in Japanese order. */
function countBy(names: (string | null | undefined)[]) {
  const counts = new Map<string, number>()
  for (const name of names)
    if (name) counts.set(name, (counts.get(name) ?? 0) + 1)
  return [...counts.entries()].sort(([a], [b]) => a.localeCompare(b, 'ja'))
}

/**
 * 絞り込み: each choice is put in force as it is pressed, and the list
 * behind follows; 条件をすべて外す clears them, and the window closes from
 * N冊を表示 or the usual ways.
 */
export function FilterDialog({
  books,
  view,
  shown,
  onChange,
  onClear,
  onClose,
}: {
  books: ListedBook[]
  view: BookListView
  shown: number
  onChange: (patch: Partial<BookListView>) => void
  onClear: () => void
  onClose: () => void
}) {
  const locations = useMemo(
    () =>
      [...new Set(books.flatMap(bookLocations))].sort((a, b) =>
        a.localeCompare(b, 'ja'),
      ),
    [books],
  )
  const names = useMemo(
    () => ({
      series: countBy(books.map((book) => book.seriesName)),
      label: countBy(books.map((book) => book.label)),
      publisher: countBy(books.map((book) => book.publisher)),
      author: countBy(
        books.flatMap((book) => [
          ...new Set(book.authors.map((author) => author.name)),
        ]),
      ),
    }),
    [books],
  )
  const empty = <T,>(values: T[]) => (values.length ? values : undefined)
  const entries = <T extends string>(labels: Record<T, string>) =>
    (Object.keys(labels) as T[]).map((value) => ({
      value,
      label: labels[value],
    }))
  return (
    <NewDialog
      title={say('filter-title')}
      description={say('filter-description')}
      onClose={onClose}
      footer={
        <>
          <button
            type="button"
            className={newButtonLook('secondary', 'h-9 px-4 text-n-sm')}
            onClick={onClear}
          >
            {say('clear')}
          </button>
          <button
            type="button"
            className={newButtonLook('primary', 'h-9 px-4 text-n-sm')}
            onClick={onClose}
          >
            {say('filter-show', { count: shown.toLocaleString() })}
          </button>
        </>
      }
    >
      <NewCheckGroup
        legend={say('status')}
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
      <NewCheckGroup
        legend={say('genre')}
        options={bookGenres.map((value) => ({
          value,
          label: bookGenreLabels[value],
        }))}
        selected={view.genre ?? []}
        onChange={(values) =>
          onChange({ genre: empty(values as (typeof bookGenres)[number][]) })
        }
      />
      <NewCheckGroup
        legend={say('location')}
        options={[
          ...locations.map((value) => ({ value, label: value })),
          { value: noLocation, label: say('unplaced') },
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
      {(['series', 'label', 'publisher', 'author'] as const).map((key) => (
        <NewNameChecks
          key={key}
          legend={say(key)}
          counts={names[key]}
          selected={view[key] ?? []}
          onChange={(values) => onChange({ [key]: empty(values) })}
        />
      ))}
      <NewRatingRange view={view} onChange={onChange} />
      <NewCheckGroup
        legend={say('condition')}
        options={acquisitionConditions.map((value) => ({
          value,
          label: acquisitionConditionLabels[value],
        }))}
        selected={view.condition ?? []}
        onChange={(values) =>
          onChange({
            condition: empty(
              values as (typeof acquisitionConditions)[number][],
            ),
          })
        }
      />
      <NewCheckGroup
        legend={say('price')}
        options={entries(priceStates)}
        selected={view.price ?? []}
        onChange={(values) =>
          onChange({
            price: empty(values as NonNullable<BookListView['price']>),
          })
        }
      />
      <NewCheckGroup
        legend={say('cover')}
        options={entries(coverStates)}
        selected={view.cover ?? []}
        onChange={(values) =>
          onChange({
            cover: empty(values as NonNullable<BookListView['cover']>),
          })
        }
      />
      <NewCheckGroup
        legend={say('amazon')}
        options={entries(amazonLinkStates)}
        selected={view.amazon ?? []}
        onChange={(values) =>
          onChange({
            amazon: empty(values as NonNullable<BookListView['amazon']>),
          })
        }
      />
    </NewDialog>
  )
}

/**
 * 並び替え: the orders, one button each; pressing one puts it in force and
 * closes the window. The current one is marked (and pressing it again
 * changes nothing).
 */
export function SortDialog({
  sort,
  onChange,
  onClose,
}: {
  sort: BookSort
  onChange: (sort: BookSort) => void
  onClose: () => void
}) {
  return (
    <NewDialog title={say('sort-title')} onClose={onClose}>
      <ul aria-label={say('sort-title')} className="-mx-4 -my-3">
        {(Object.keys(bookSorts) as BookSort[]).map((value) => (
          <li key={value}>
            <button
              type="button"
              aria-current={value === sort ? 'true' : undefined}
              className="flex min-h-12 w-full items-center justify-between gap-3 px-4 text-left text-n-body hover:bg-n-surface focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-n-accent"
              onClick={() => {
                onChange(value)
                onClose()
              }}
            >
              <span className={cn(value === sort && 'font-bold')}>
                {bookSorts[value]}
              </span>
              {value === sort && (
                <Check aria-hidden="true" className="size-5 text-n-accent" />
              )}
            </button>
          </li>
        ))}
      </ul>
    </NewDialog>
  )
}
