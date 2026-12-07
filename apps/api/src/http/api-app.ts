import { OpenAPIHono } from '@hono/zod-openapi'
import type { Env } from 'hono'

/**
 * An app of OpenAPI routes. A request its schemas refuse is answered
 * `400 { error: 'Invalid request' }`, saying no more about why.
 */
export function createApiApp<TEnv extends Env>() {
  return new OpenAPIHono<TEnv>({
    defaultHook: (result, c) => {
      if (!result.success) return c.json({ error: 'Invalid request' }, 400)
    },
  })
}
