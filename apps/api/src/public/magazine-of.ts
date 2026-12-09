import type { PublicMagazine } from '../../../shared/public-account'
import { whole } from './field-values'

/** A magazine issue, or null for a book: undefined if it is off. */
export function magazineOf(value: unknown): PublicMagazine | null | undefined {
  if (value === undefined || value === null) return null
  if (typeof value !== 'object') return undefined
  const m = value as Record<string, unknown>
  if (
    typeof m.code !== 'string' ||
    !/^\d{5}$/.test(m.code) ||
    !whole(m.year, 1900, 2099) ||
    !whole(m.issue, 0, 99) ||
    !(m.week === null || m.week === undefined || whole(m.week, 1, 5)) ||
    !(m.extra === undefined || typeof m.extra === 'boolean')
  )
    return undefined
  return {
    code: m.code,
    year: m.year,
    issue: m.issue,
    week: m.week ?? null,
    extra: m.extra ?? false,
  }
}
