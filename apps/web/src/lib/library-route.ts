import { SpaceRoute } from './sealed-space/space-route'
import type { SealedBooks } from './sealed-books'
import { answered } from './sealed-space/answered'

import { textOf } from './text/text'
import appText from '../text/app.gen'

const say = textOf(appText)
// The library (books and magazines), encrypted and answered in this tab.
// Opened by the SealedLibraryProvider; the pages send their requests
// through `booksFetch`.

export const libraryRoute = new SpaceRoute<SealedBooks>({
  get locked() {
    return say('library-route.locked')
  },
  get notOpened() {
    return say('library-route.not-opened')
  },
})

/** Called after `booksFetch` changed the library (to sync the shelves). */
let changed: (() => void) | undefined

export function onLibraryChange(listener: () => void) {
  changed = listener
  return () => {
    if (changed === listener) changed = undefined
  }
}

/**
 * A request to the library (`path` as below `/api/v1/books` once was),
 * answered by the encrypted library in this tab.
 */
export async function booksFetch(
  path: string,
  init: RequestInit = {},
): Promise<Response> {
  const library = await libraryRoute.open()
  const method = init.method ?? 'GET'
  const result = await answered(() =>
    library.request(
      method,
      path,
      typeof init.body === 'string' ? JSON.parse(init.body) : undefined,
    ),
  )
  if (method !== 'GET' && result.status < 300) changed?.()
  return new Response(
    result.json === undefined ? null : JSON.stringify(result.json),
    {
      status: result.status,
      headers: { 'Content-Type': 'application/json' },
    },
  )
}
