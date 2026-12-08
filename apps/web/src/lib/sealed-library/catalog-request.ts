import type { CatalogRecord } from '../../../../shared/book-catalog'
import { apiFetch } from '../api/api-fetch'

/** A book's catalog record by ISBN; null when no catalog knows it. */
export async function catalog(isbn13: string) {
  const response = await apiFetch(
    `/books/catalog?${new URLSearchParams({ isbn: isbn13 })}`,
    // As before: the browser's own rules decide (the API sets none).
    { cache: 'default' },
  )
  if (response.status === 404) return null
  if (!response.ok) throw new Error('Failed to look up the book')
  return (await response.json()) as CatalogRecord
}
