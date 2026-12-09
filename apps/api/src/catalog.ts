import { createRoute, z } from '@hono/zod-openapi'

import { createApiApp } from './http/api-app'
import { errorResponse, json } from './http/openapi-responses'
import { sessionUser } from './http/signed-in-user'
import type { AuthBindings } from './auth'
import { lookupBook } from './book-lookup'
import { normalizeIsbn } from '../../shared/ean13'

// What the catalogs (openBD, NDL, Google Books) say about an ISBN, and
// nothing of the user's library: the browser matches it against the
// encrypted library itself (`catalogSuggestion`).

const contributor = z.object({ name: z.string(), role: z.string().nullable() })

const catalogRoute = createRoute({
  method: 'get',
  path: '/catalog',
  request: { query: z.object({ isbn: z.string() }) },
  responses: {
    200: json(
      z.object({
        isbn13: z.string(),
        title: z.string(),
        subtitle: z.string().nullable(),
        publisher: z.string().nullable(),
        publishedDate: z.string().nullable(),
        description: z.string().nullable(),
        coverImageUrl: z.string().nullable(),
        metadataSource: z.enum(['openbd', 'ndl', 'google_books']),
        metadataSourceId: z.string(),
        amazonUrl: z.string(),
        amazonProductUrl: z.string().nullable(),
        authors: z.array(contributor),
        seriesHints: z.array(
          z.object({ label: z.string(), value: z.string() }),
        ),
      }),
      'What the catalogs say about the ISBN',
    ),
    400: errorResponse('Invalid ISBN'),
    401: errorResponse('Unauthorized'),
    404: errorResponse('Metadata not found'),
  },
})

export const catalogApp = createApiApp<{ Bindings: AuthBindings }>()

catalogApp.openapi(catalogRoute, async (c) => {
  // Checked after the query, as the route's own answer.
  if (!(await sessionUser(c))) return c.json({ error: 'Unauthorized' }, 401)
  const isbn13 = normalizeIsbn(c.req.valid('query').isbn)
  if (!isbn13) return c.json({ error: 'Invalid ISBN-13' }, 400)
  const result = await lookupBook(isbn13, c.env)
  if (!result) return c.json({ error: 'Book metadata not found' }, 404)
  return c.json(result, 200)
})
