import { booksFetch } from '#/lib/library-route'
import { BookRequestError } from './book-request-error'
import type { Book } from './types'

/** Sends a request to the library and reads its answer; refused, it throws. */
export async function bookRequest<T>(
  path: string,
  method: 'GET' | 'PATCH' | 'POST' | 'PUT',
  body?: unknown,
): Promise<T> {
  const response = await booksFetch(path, {
    method,
    credentials: 'include',
    ...(body === undefined
      ? {}
      : {
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        }),
  })
  if (!response.ok) throw new BookRequestError(response.status)
  return (await response.json()) as T
}

/** Changes some of a book's fields and returns the book as saved. */
export function patchBook(id: string, change: Record<string, unknown>) {
  return bookRequest<Book>(`/${id}`, 'PATCH', change)
}
