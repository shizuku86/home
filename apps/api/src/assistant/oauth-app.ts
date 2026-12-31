import { Hono } from 'hono'
import type { Context } from 'hono'

import type { ApiBindings } from '../bindings'
import { consentUrlOf, issuerOf, mcpUrlOf, scope } from './clients'
import { renew, takeUp } from './grants'
import type { Tokens } from './grants'

// The parts of OAuth 2.1 ChatGPT itself calls: where things are
// (RFC 8414, RFC 9728), and tokens for a code. What the user answers is in
// connect-app.ts.

type Env = { Bindings: ApiBindings }

export const wellKnownApp = new Hono<Env>()

const resource = (c: Context<Env>) =>
  c.json({
    resource: mcpUrlOf(c.env),
    authorization_servers: [issuerOf(c.env)],
    scopes_supported: [scope],
    bearer_methods_supported: ['header'],
  })
// The address for this path (RFC 9728 3.1), and the one of the origin.
wellKnownApp.get('/oauth-protected-resource', resource)
wellKnownApp.get('/oauth-protected-resource/api/v1/mcp', resource)

wellKnownApp.get('/oauth-authorization-server', (c) =>
  c.json({
    issuer: issuerOf(c.env),
    authorization_endpoint: consentUrlOf(c.env),
    token_endpoint: `${issuerOf(c.env)}/api/v1/assistant/token`,
    response_types_supported: ['code'],
    grant_types_supported: ['authorization_code', 'refresh_token'],
    code_challenge_methods_supported: ['S256'],
    token_endpoint_auth_methods_supported: ['none'],
    client_id_metadata_document_supported: true,
    authorization_response_iss_parameter_supported: true,
    scopes_supported: [scope],
  }),
)

export const tokenApp = new Hono<Env>()

tokenApp.post('/', async (c) => {
  c.header('Cache-Control', 'no-store')
  c.header('Pragma', 'no-cache')
  const refuse = (error: string) => c.json({ error }, 400)
  const ip = c.req.header('CF-Connecting-IP') ?? 'unknown'
  const { success } = await c.env.AUTH_RATE_LIMITER.limit({
    key: `assistant-token:${ip}`,
  })
  if (!success) {
    c.header('Retry-After', '60')
    return c.json({ error: 'temporarily_unavailable' }, 429)
  }
  if (
    !/^application\/x-www-form-urlencoded\b/i.test(
      c.req.header('Content-Type') ?? '',
    )
  )
    return refuse('invalid_request')
  const form = new URLSearchParams(await c.req.text())
  const of = (name: string) => form.get(name) ?? ''
  // One resource only: a token asked for another is not given.
  if (form.has('resource') && of('resource') !== mcpUrlOf(c.env))
    return refuse('invalid_target')
  const now = Date.now()
  let tokens: Tokens | undefined
  switch (of('grant_type')) {
    case 'authorization_code':
      tokens = await takeUp(
        c.env.DB,
        {
          code: of('code'),
          clientId: of('client_id'),
          redirectUri: of('redirect_uri'),
          verifier: of('code_verifier'),
        },
        now,
      )
      break
    case 'refresh_token':
      tokens = await renew(
        c.env.DB,
        { refresh: of('refresh_token'), clientId: of('client_id') },
        now,
      )
      break
    default:
      return refuse('unsupported_grant_type')
  }
  if (!tokens) return refuse('invalid_grant')
  return c.json({
    access_token: tokens.access,
    token_type: 'Bearer',
    expires_in: tokens.expiresIn,
    refresh_token: tokens.refresh,
    scope,
  })
})
