import type { CatalogRecord } from '../../../../shared/book-catalog'
import { planAddTags } from './add-tags'
import type { BookContext } from './book-context'
import { seriesIdOf, viewOf } from './book-view'
import { planBulk } from './bulk-update'
import { planCreate } from './create-book'
import { listBooks, namesBy, seriesAuthors } from './library-queries'
import { answer, fail } from '../sealed-records/record-response'
import type { RecordResponse } from '../sealed-records/record-response'
import { lookupBook } from './lookup-book'
import { planRateSeries } from './rate-series'
import { Refusal } from './refusal'
import { planRemove } from './remove-book'
import type { Body } from './request-fields'
import { planUpdate } from './update-book'

/**
 * Answers one request of the books API (`path` below `/api/v1/books`, with
 * its query string) from the encrypted library (docs/library-api.md).
 */
export async function answerRequest(
  context: BookContext,
  catalog: (isbn13: string) => Promise<CatalogRecord | null>,
  method: string,
  path: string,
  body?: unknown,
): Promise<RecordResponse> {
  const { entries } = context
  const url = new URL(path || '/', 'https://library.invalid')
  const parts = url.pathname.split('/').filter(Boolean).map(decodeURIComponent)
  const input = (body ?? {}) as Body
  try {
    if (method === 'GET') {
      if (parts.length === 0) {
        await entries.reload()
        return answer(200, listBooks(entries.live()))
      }
      if (parts[0] === 'lookup' && parts.length === 1)
        return await lookupBook(url.searchParams, entries, catalog)
      await entries.ensureLoaded()
      const live = entries.live()
      if (parts[0] === 'series' && parts.length === 1)
        return answer(
          200,
          namesBy(live, (book) => [book.seriesName]).map((name) => ({
            id: seriesIdOf(name),
            name,
          })),
        )
      if (parts[0] === 'series' && parts[1] === 'authors')
        return answer(200, seriesAuthors(live, url.searchParams.get('name')))
      if (parts[0] === 'tags' && parts.length === 1)
        return answer(
          200,
          namesBy(live, (book) => book.tags),
        )
      if (parts[0] === 'authors' && parts.length === 1)
        return answer(
          200,
          namesBy(live, (book) => book.authors.map((a) => a.name)),
        )
      if (parts[0] === 'locations' && parts.length === 1)
        return answer(
          200,
          namesBy(live, (book) => book.copies.map((c) => c.locationName)),
        )
      if (parts.length === 1) {
        const entry = entries.get(parts[0])
        return entry
          ? answer(200, viewOf(parts[0], entry.value))
          : fail(404, 'Not found')
      }
    }
    const run = (plan: () => ReturnType<typeof planCreate>) =>
      entries.change(plan)
    if (method === 'POST' && parts.length === 0)
      return await run(() => planCreate(input, context))
    if (method === 'POST' && parts[0] === 'bulk' && parts.length === 1)
      return await run(() => planBulk(input, context))
    if (method === 'POST' && parts.length === 2 && parts[1] === 'tags')
      return await run(() => planAddTags(parts[0], input, context))
    if (method === 'PATCH' && parts.length === 1)
      return await run(() => planUpdate(parts[0], input, context))
    if (method === 'DELETE' && parts.length === 1)
      return await run(() => planRemove(parts[0], context))
    if (
      method === 'PUT' &&
      parts[0] === 'series' &&
      parts.length === 3 &&
      parts[2] === 'rating'
    )
      return await run(() => planRateSeries(parts[1], input, context))
    return fail(404, 'Not found')
  } catch (cause) {
    if (cause instanceof Refusal) return cause.response
    throw cause
  }
}
