import { createRoute, z } from '@hono/zod-openapi'
import { body, okResponse } from '../http/openapi-responses'
import { controlErrors } from './control-app'
import type { ControlApp } from './control-app'

/** An APNs device token: 32 bytes or more, as hex. */
const deviceToken = z.string().regex(/^[0-9a-f]{64,200}$/)

export function routePutDevice(controlApp: ControlApp) {
  controlApp.openapi(
    createRoute({
      method: 'put',
      path: '/devices',
      request: body(z.object({ token: deviceToken }).strict()),
      responses: { 200: okResponse, ...controlErrors },
    }),
    async (c) => {
      const { token } = c.req.valid('json')
      // The last user to register a device is the one whose hold it follows.
      await c.env.DB.prepare(
        `INSERT INTO push_device (token, user_id, updated_at) VALUES (?, ?, ?)
        ON CONFLICT (token) DO UPDATE SET
          user_id = excluded.user_id, updated_at = excluded.updated_at`,
      )
        .bind(token, c.get('controlUserId'), Date.now())
        .run()
      return c.json({ ok: true as const }, 200)
    },
  )
}
