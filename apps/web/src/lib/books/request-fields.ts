import {
  bookGenres,
  isValidRating,
  readingStatuses,
} from '../../../../shared/book-classification'
import type { ReadingStatus } from '../../../../shared/book-classification'
import { normalizeBookText } from '../../../../shared/book-text'
import { normalizeContributors } from '../../../../shared/book-contributors'
import { refuse } from './refusal'
import type { PriceStatus, Visibility } from './stored-book'

// The fields of a request body, checked as the API checks them: anything
// off refuses the request with 400.

export type Body = Record<string, unknown>

export const visibilityOf = (value: unknown): Visibility | undefined =>
  value === 'public' || value === 'private' ? value : undefined

/** A persona ID, as the API makes them (UUID v4). */
const personaIdPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/
/**
 * The accounts after the main one a book is shown on (A2), sorted and
 * without repeats; undefined when not a list of up to 4 persona IDs.
 */
export const shownToOf = (value: unknown): string[] | undefined =>
  Array.isArray(value) &&
  value.length <= 4 &&
  value.every((id) => typeof id === 'string' && personaIdPattern.test(id))
    ? [...new Set(value as string[])].sort()
    : undefined

export const toTenths = (rating: number | null) =>
  rating === null ? null : Math.round(rating * 10)
export const normalizeGenres = (genres: readonly string[]) =>
  bookGenres.filter((genre) => genres.includes(genre))
export const str = (body: Body, key: string) => {
  const value = body[key]
  if (value === undefined) return undefined
  if (value === null) return null
  if (typeof value !== 'string') return refuse(400, 'Invalid request')
  return value.trim()
}
export const has = (body: Body, key: string) => body[key] !== undefined

export function ratingOf(value: unknown): number | null | undefined {
  if (value === undefined || value === null) return value
  if (typeof value !== 'number' || !isValidRating(value))
    return refuse(400, 'Invalid request')
  return value
}

export function statusOf(value: unknown): ReadingStatus | undefined {
  if (value === undefined) return undefined
  if (!(readingStatuses as readonly unknown[]).includes(value))
    return refuse(400, 'Invalid request')
  return value as ReadingStatus
}

/** What a copy cost, as sent (see the API's `purchasePriceSchema`). */
export function priceOf(value: unknown): {
  purchasePrice: number | null
  priceStatus: PriceStatus | null
} {
  if (value === null) return { purchasePrice: null, priceStatus: null }
  if (value === 'none' || value === 'unknown')
    return { purchasePrice: null, priceStatus: value }
  if (
    typeof value === 'number' &&
    Number.isInteger(value) &&
    value >= 0 &&
    value <= 100_000_000
  )
    return { purchasePrice: value, priceStatus: null }
  return refuse(400, 'Invalid request')
}

export function tagsOf(value: unknown): string[] {
  if (!Array.isArray(value) || value.length > 30)
    return refuse(400, 'Invalid request')
  return [
    ...new Set(
      value
        .map((tag) => (typeof tag === 'string' ? normalizeBookText(tag) : null))
        .filter((tag): tag is string => !!tag),
    ),
  ]
}

export function authorsOf(value: unknown) {
  if (!Array.isArray(value)) return refuse(400, 'Invalid request')
  return normalizeContributors(
    value.map((a: { name?: unknown; role?: unknown } | null) => ({
      name: typeof a?.name === 'string' ? a.name : '',
      role: typeof a?.role === 'string' ? a.role : null,
    })),
  )
}

/** A list price as sent: whole yen, or none. */
export function listPriceOf(value: unknown): number | null {
  if (value === undefined || value === null) return null
  if (
    typeof value === 'number' &&
    Number.isInteger(value) &&
    value >= 0 &&
    value <= 100_000_000
  )
    return value
  return refuse(400, 'Invalid request')
}

export const urlOf = (value: unknown, normalize?: (url: string) => string) => {
  if (value === undefined || value === null) return value
  if (typeof value !== 'string' || !URL.canParse(value))
    return refuse(400, 'Invalid request')
  return normalize ? normalize(value) : value
}
