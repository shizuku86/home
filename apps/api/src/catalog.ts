import { OpenAPIHono, createRoute, z } from '@hono/zod-openapi'

import { createAuth } from './auth'
import type { AuthBindings } from './auth'
import { lookupBook } from './book-lookup'

// What the catalogs (openBD, NDL, Google Books) say about an ISBN, and
// nothing of the user's library: the browser matches it against the
// encrypted library itself (`catalogSuggestion`).

/** The ISBN-13 with its check digit verified; null when it is not one. */
export function normalizeIsbn(value?: string) {
  if (!value) return null
  const normalized = value.replace(/[-\s]/g, '').toUpperCase()
  if (!/^\d{13}$/.test(normalized)) return null
  const expected = Number(normalized[12])
  const sum = normalized
    .slice(0, 12)
    .split('')
    .reduce(
      (total, digit, index) => total + Number(digit) * (index % 2 ? 3 : 1),
      0,
    )
  return (10 - (sum % 10)) % 10 === expected ? normalized : null
}

const error = {
  content: { 'application/json': { schema: z.object({ error: z.string() }) } },
}
const contributor = z.object({ name: z.string(), role: z.string().nullable() })

const catalogRoute = createRoute({
  method: 'get',
  path: '/catalog',
  request: { query: z.object({ isbn: z.string() }) },
  responses: {
    200: {
      content: {
        'application/json': {
          schema: z.object({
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
        },
      },
      description: 'What the catalogs say about the ISBN',
    },
    400: { ...error, description: 'Invalid ISBN' },
    401: { ...error, description: 'Unauthorized' },
    404: { ...error, description: 'Metadata not found' },
  },
})

export const catalogApp = new OpenAPIHono<{ Bindings: AuthBindings }>({
  defaultHook: (result, c) => {
    if (!result.success) return c.json({ error: 'Invalid request' }, 400)
  },
})

catalogApp.openapi(catalogRoute, async (c) => {
  const session = await createAuth(c.env).api.getSession({
    headers: c.req.raw.headers,
  })
  if (!session) return c.json({ error: 'Unauthorized' }, 401)
  const isbn13 = normalizeIsbn(c.req.valid('query').isbn)
  if (!isbn13) return c.json({ error: 'Invalid ISBN-13' }, 400)
  const result = await lookupBook(isbn13, c.env)
  if (!result) return c.json({ error: 'Book metadata not found' }, 404)
  return c.json(result, 200)
})
