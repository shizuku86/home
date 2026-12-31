import { OpenAPIHono, createRoute, z } from '@hono/zod-openapi'
import { swaggerUI } from '@hono/swagger-ui'
import { cors } from 'hono/cors'
import { HTTPException } from 'hono/http-exception'
import { secureHeaders } from 'hono/secure-headers'

import { createAuth, isOwner } from './auth'
import { spacesApp } from './spaces'
import { catalogApp } from './catalog'
import { consultApp } from './consult'
import { controlApp } from './control'
import { connectApp } from './assistant/connect-app'
import { mcpApp } from './assistant/mcp-app'
import { tokenApp, wellKnownApp } from './assistant/oauth-app'
import { inboxApp } from './inbox/inbox-app'
import { followsApp } from './follows'
import { invitesApp } from './invites'
import { keysApp } from './keys'
import { audiencesApp, sealedItemsApp } from './sealed'
import { getCloudflareUsage } from './cloudflare-usage'
import { trustedOrigins } from './origins'
import { expireSharedCookies } from './http/expire-shared-cookies'
import { makesSessionsHere } from './http/session-host'
import { profilesApp } from './profiles'
import type { ApiBindings } from './bindings'
import { blobsApp } from './blobs'
import { personasApp } from './personas'
import { publicApp } from './public'

type Bindings = ApiBindings

const app = new OpenAPIHono<{ Bindings: Bindings }>()

// Resources stay with this origin, except photos (record-photos.ts), which
// the web app on the same site shows.
app.use('*', secureHeaders({ crossOriginResourcePolicy: false }))
// The session cookies were once sent to every subdomain: drop those.
app.use('/api/*', expireSharedCookies)
app.use('*', async (c, next) => {
  await next()
  if (!c.res.headers.has('Cross-Origin-Resource-Policy'))
    c.header('Cross-Origin-Resource-Policy', 'same-origin')
})

app.use(
  '/api/*',
  cors({
    credentials: true,
    origin: (origin, c) => {
      return trustedOrigins(c.env).includes(origin) ? origin : null
    },
  }),
)

app.use('/api/auth/*', async (c, next) => {
  if (!makesSessionsHere(c.env, c.req.url))
    return c.json({ error: 'Sign in on the web app' }, 403)
  const origin = c.req.header('Origin')
  if (origin && !trustedOrigins(c.env).includes(origin)) {
    return c.json({ error: 'Untrusted origin' }, 403)
  }

  if (!['POST', 'PUT', 'PATCH', 'DELETE'].includes(c.req.method)) {
    return next()
  }

  const ip = c.req.header('CF-Connecting-IP') ?? 'unknown'
  const { success } = await c.env.AUTH_RATE_LIMITER.limit({
    key: `${ip}:${c.req.path}`,
  })
  if (!success) {
    c.header('Retry-After', '60')
    return c.json({ error: 'Too many requests' }, 429)
  }

  return next()
})

app.all('/api/auth/*', (c) => createAuth(c.env).handler(c.req.raw))
app.use('/api/v1/*', async (c, next) => {
  const origin = c.req.header('Origin')
  const mutatesState = ['POST', 'PUT', 'PATCH', 'DELETE'].includes(c.req.method)
  if (mutatesState && origin && !trustedOrigins(c.env).includes(origin)) {
    return c.json({ error: 'Untrusted origin' }, 403)
  }
  return next()
})
app.route('/api/v1/books', catalogApp)
app.route('/api/v1/keys', keysApp)
app.route('/api/v1/invites', invitesApp)
app.route('/api/v1/follows', followsApp)
app.route('/api/v1/audiences', audiencesApp)
app.route('/api/v1/sealed-items', sealedItemsApp)
app.route('/api/v1/blobs', blobsApp)
app.route('/api/v1/profiles', profilesApp)
app.route('/api/v1/personas', personasApp)
app.route('/api/v1/public', publicApp)
app.route('/api/v1/spaces', spacesApp)
app.route('/api/v1/control', controlApp)
app.route('/api/v1/consult', consultApp)
app.route('/api/v1/inbox', inboxApp)
app.route('/api/v1/assistant/token', tokenApp)
app.route('/api/v1/assistant', connectApp)
app.route('/api/v1/mcp', mcpApp)
app.route('/.well-known', wellKnownApp)

const healthRoute = createRoute({
  method: 'get',
  path: '/api/v1/health',
  responses: {
    200: {
      content: {
        'application/json': {
          schema: z.object({ status: z.literal('ok') }),
        },
      },
      description: 'The API is available',
    },
  },
})

app.openapi(healthRoute, (c) => c.json({ status: 'ok' as const }))

app.get('/api/v1/cloudflare/usage', async (c) => {
  const auth = createAuth(c.env)
  const session = await auth.api.getSession({ headers: c.req.raw.headers })
  if (!session) return c.json({ error: 'Unauthorized' }, 401)
  // Account-wide usage is the operator's business, not an invited user's.
  if (!isOwner(c.env, session.user)) return c.json({ error: 'Forbidden' }, 403)

  try {
    const usage = await getCloudflareUsage(c.env)
    return c.json(usage)
  } catch (error) {
    const notConfigured =
      error instanceof Error &&
      error.message === 'CLOUDFLARE_ANALYTICS_NOT_CONFIGURED'
    console.error('Unable to load Cloudflare usage', error)
    return c.json(
      { error: notConfigured ? 'Not configured' : 'Unable to load usage' },
      notConfigured ? 503 : 502,
    )
  }
})

app.doc('/api/v1/openapi.json', {
  openapi: '3.1.0',
  info: {
    title: 'shizuku86 API',
    version: '0.1.0',
  },
})

// The same document to read and try in a browser. Reads work with the
// signed-in session on this origin; changes are refused here by the origin
// check above, since this page is not one of the web app's origins.
app.get('/api/v1/docs', swaggerUI({ url: '/api/v1/openapi.json' }))

app.onError((error, c) => {
  if (error instanceof HTTPException) return error.getResponse()

  console.error(
    JSON.stringify({
      event: 'unhandled_api_error',
      message: error.message,
      method: c.req.method,
      path: c.req.path,
      rayId: c.req.header('CF-Ray') ?? null,
      stack: error.stack,
    }),
  )
  return c.json({ error: 'Internal server error' }, 500)
})

export default app
