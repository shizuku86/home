import { createRoute, z } from '@hono/zod-openapi'
import { createApiApp } from '../http/api-app'
import {
  body,
  errorResponse,
  json,
  okResponse,
} from '../http/openapi-responses'
import { isWrite, signedInUser } from '../http/signed-in-user'
import type { ApiBindings } from '../bindings'
import { isChatGpt, issuerOf, mcpUrlOf } from './clients'
import { allow, connectedAt, disconnect } from './grants'

// The user's own side of the connection (docs/food-inbox.md), from the web
// app: whether ChatGPT is connected, allowing it, and ending it.

type ConnectEnv = {
  Bindings: ApiBindings
  Variables: { connectUserId: string }
}

const errors = {
  400: errorResponse('Invalid request'),
  401: errorResponse('Unauthorized'),
  403: errorResponse('Forbidden'),
  404: errorResponse('Not found'),
  409: errorResponse('Conflict'),
}

export const connectApp = createApiApp<ConnectEnv>()
connectApp.use('*', async (c, next) => {
  // Allowed by a press on the web app's page only, never by a link.
  const user = await signedInUser(c, { write: isWrite(c), webAppOnly: true })
  if (user instanceof Response) return user
  c.set('connectUserId', user.id)
  c.header('Cache-Control', 'no-store')
  return next()
})

connectApp.openapi(
  createRoute({
    method: 'get',
    path: '/',
    responses: {
      200: json(
        z.object({
          /** Since when ChatGPT is connected (ms); null when it is not. */
          connectedAt: z.number().int().nullable(),
          /** What ChatGPT is given to connect to. */
          url: z.string(),
        }),
        'Whether ChatGPT is connected',
      ),
      ...errors,
    },
  }),
  async (c) =>
    c.json(
      {
        connectedAt: await connectedAt(c.env.DB, c.get('connectUserId')),
        url: mcpUrlOf(c.env),
      },
      200,
    ),
)

connectApp.openapi(
  createRoute({
    method: 'delete',
    path: '/',
    responses: { 200: okResponse, ...errors },
  }),
  async (c) => {
    await disconnect(c.env.DB, c.get('connectUserId'))
    return c.json({ ok: true as const }, 200)
  },
)

const text = z.string().max(2000)
const answer = z.object({
  allowed: z.boolean(),
  /** What ChatGPT opened the page with. */
  request: z.object({
    client_id: text,
    redirect_uri: text,
    response_type: text.optional(),
    code_challenge: text.optional(),
    code_challenge_method: text.optional(),
    resource: text.optional(),
    state: text.optional(),
  }),
})

connectApp.openapi(
  createRoute({
    method: 'post',
    path: '/answer',
    request: body(answer),
    responses: {
      200: json(
        z.object({ redirect: z.string() }),
        'Where the browser goes back to ChatGPT, with the answer',
      ),
      ...errors,
    },
  }),
  async (c) => {
    const { allowed, request } = c.req.valid('json')
    // Not ChatGPT: nothing is sent back, as the address may be anyone's.
    if (!isChatGpt(request.client_id, request.redirect_uri))
      return c.json({ error: 'Unknown client' }, 400)
    const back = (result: Record<string, string>) => {
      const url = new URL(request.redirect_uri)
      const all = { ...result, iss: issuerOf(c.env) }
      for (const [name, value] of Object.entries(all))
        url.searchParams.set(name, value)
      if (request.state !== undefined)
        url.searchParams.set('state', request.state)
      return c.json({ redirect: url.href }, 200)
    }
    if (request.response_type !== 'code')
      return back({ error: 'unsupported_response_type' })
    if (
      request.code_challenge_method !== 'S256' ||
      !/^[\w-]{43}$/.test(request.code_challenge ?? '')
    )
      return back({ error: 'invalid_request' })
    if (request.resource !== undefined && request.resource !== mcpUrlOf(c.env))
      return back({ error: 'invalid_target' })
    if (!allowed) return back({ error: 'access_denied' })
    return back({
      code: await allow(
        c.env.DB,
        {
          userId: c.get('connectUserId'),
          clientId: request.client_id,
          redirectUri: request.redirect_uri,
          challenge: request.code_challenge!,
        },
        Date.now(),
      ),
    })
  },
)
