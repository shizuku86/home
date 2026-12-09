import { isValidRating } from '../../../../shared/book-classification'
import type {
  BookGenre,
  ReadingStatus,
} from '../../../../shared/book-classification'
import type { AmazonLinkState } from '../../../../shared/amazon-url'
import {
  acquisitionConditions,
  amazonLinkStates,
  coverStates,
  priceStates,
} from './options'
import { bookLayouts, bookGroupings } from '../../../../shared/list-view'
import { bookSorts } from '../../../../shared/book-order'
import type { BookGrouping, BookLayout } from '../../../../shared/list-view'
import type { AcquisitionCondition, CoverState, PriceState } from './options'
import type { BookSort } from '../../../../shared/book-order'

/**
 * The list's view, kept in the URL. Each filter holds the values to keep;
 * several values in one filter match any of them (積読 or 読書中), and
 * different filters must all match.
 */
export interface BookListView {
  q?: string
  status?: ReadingStatus[]
  genre?: BookGenre[]
  location?: string[]
  /** Also keep books with no storage location on any copy. */
  unplaced?: boolean
  series?: string[]
  /** The imprint, such as `角川文庫`. */
  label?: string[]
  publisher?: string[]
  /** Any of the book's contributors. */
  author?: string[]
  /** How a copy was bought. Checked together with `price` per copy. */
  condition?: AcquisitionCondition[]
  /** Whether a copy's purchase price is filled in. */
  price?: PriceState[]
  /** Where the saved cover comes from. */
  cover?: CoverState[]
  /** Whether the Amazon page is the ISBN's own. */
  amazon?: AmazonLinkState[]
  /** Lowest and highest score to keep, 1.0–5.0. */
  ratingMin?: number
  ratingMax?: number
  /** Also keep books without a score. */
  unrated?: boolean
  /**
   * Each series once (by its lowest volume), or every book on its own.
   * Unset, like `sort` and `layout`, follows the user's defaults.
   */
  group?: BookGrouping
  sort?: BookSort
  layout?: BookLayout
}

/** True when the view has no search, filter, sort, grouping or layout set. */
export function isDefaultView(view: BookListView) {
  return Object.values(view).every((value) => value === undefined)
}

/** How many filters (not values) are active, for the filter button. */
export function activeFilterCount(view: BookListView) {
  return [
    view.status?.length,
    view.genre?.length,
    view.location?.length || view.unplaced,
    view.series?.length,
    view.label?.length,
    view.publisher?.length,
    view.author?.length,
    view.condition?.length,
    view.price?.length,
    view.cover?.length,
    view.amazon?.length,
    view.ratingMin != null || view.ratingMax != null || view.unrated,
  ].filter(Boolean).length
}

/**
 * The grouping a link asks for. Older links said `grouped=true` (each
 * series once) or `ungrouped=true` (every book on its own).
 */
function groupOf(search: Record<string, unknown>): BookGrouping | undefined {
  if (bookGroupings.includes(search.group as BookGrouping))
    return search.group as BookGrouping
  if (search.ungrouped === true || search.ungrouped === 'true') return 'book'
  if (search.grouped === true || search.grouped === 'true') return 'series'
  return undefined
}

/** Validates the list's URL search params, dropping unknown values. */
export function parseBookListView(
  search: Record<string, unknown>,
  options: { statuses: readonly string[]; genres: readonly string[] },
): BookListView {
  const text = (value: unknown) =>
    typeof value === 'string' && value.trim() ? value.slice(0, 200) : undefined
  // Arrays from the URL; a lone string is accepted for older links.
  const list = (value: unknown) => {
    const values = Array.isArray(value) ? value : [value]
    const kept = values
      .map(text)
      .filter((item): item is string => !!item)
      .slice(0, 200)
    return kept.length ? [...new Set(kept)] : undefined
  }
  const listOf = <T extends string>(
    value: unknown,
    allowed: readonly string[],
  ) => list(value)?.filter((item): item is T => allowed.includes(item))
  const nonEmpty = <T>(value: T[] | undefined) =>
    value && value.length ? value : undefined
  const sort =
    typeof search.sort === 'string' && search.sort in bookSorts
      ? (search.sort as BookSort)
      : undefined
  const flag = (value: unknown) =>
    value === true || value === 'true' || undefined
  const rating = (value: unknown) => {
    const number = typeof value === 'string' ? Number(value) : value
    return typeof number === 'number' && isValidRating(number)
      ? Math.round(number * 10) / 10
      : undefined
  }
  return {
    q: text(search.q),
    status: nonEmpty(listOf<ReadingStatus>(search.status, options.statuses)),
    genre: nonEmpty(listOf<BookGenre>(search.genre, options.genres)),
    location: list(search.location),
    unplaced:
      search.unplaced === true || search.unplaced === 'true' || undefined,
    series: list(search.series),
    label: list(search.label),
    publisher: list(search.publisher),
    author: list(search.author),
    condition: nonEmpty(
      listOf<AcquisitionCondition>(search.condition, acquisitionConditions),
    ),
    price: nonEmpty(listOf<PriceState>(search.price, Object.keys(priceStates))),
    cover: nonEmpty(listOf<CoverState>(search.cover, Object.keys(coverStates))),
    amazon: nonEmpty(
      listOf<AmazonLinkState>(search.amazon, Object.keys(amazonLinkStates)),
    ),
    ratingMin: rating(search.ratingMin),
    ratingMax: rating(search.ratingMax),
    unrated: flag(search.unrated),
    group: groupOf(search),
    sort,
    layout: bookLayouts.includes(search.layout as BookLayout)
      ? (search.layout as BookLayout)
      : undefined,
  }
}

/**
 * The view of someone else's shelf: the filters and sorts about the owner's
 * copies (places, prices, covers, Amazon, 更新順) are dropped, as a shelf
 * has none of that, even when an old or edited URL carries them.
 */
export function sharedView(view: BookListView): BookListView {
  const {
    location: _location,
    unplaced: _unplaced,
    condition: _condition,
    price: _price,
    cover: _cover,
    amazon: _amazon,
    ...kept
  } = view
  return kept.sort === 'updated' ? { ...kept, sort: undefined } : kept
}
