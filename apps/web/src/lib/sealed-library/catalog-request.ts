import type { CatalogRecord } from '../../../../shared/book-catalog'
import { apiOrigin } from '../auth-client'

/** A book's catalog record by ISBN; null when no catalog knows it. */
export async function catalog(isbn13: string) {
  const response = await fetch(
    `${apiOrigin}/api/v1/books/catalog?${new URLSearchParams({ isbn: isbn13 })}`,
    { credentials: 'include' },
  )
  if (response.status === 404) return null
  if (!response.ok) throw new Error('Failed to look up the book')
  return (await response.json()) as CatalogRecord
}
