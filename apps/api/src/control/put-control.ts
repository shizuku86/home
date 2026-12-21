import { createRoute, z } from '@hono/zod-openapi'
import { body } from '../http/openapi-responses'
import { controlErrors, controlResponse } from './control-app'
import type { ControlApp } from './control-app'

export function routePutControl(controlApp: ControlApp) {
  controlApp.openapi(
    createRoute({
      method: 'put',
      path: '/',
      request: body(z.object({ controlled: z.boolean() }).strict()),
      responses: { 200: controlResponse, ...controlErrors },
    }),
    async (c) => {
      const { controlled } = c.req.valid('json')
      // Every press is a new change, the same value too: a device that was
      // freed on its own screen is held again by the next 制御する.
      const changedAt = Date.now()
      await c.env.DB.prepare(
        `INSERT INTO device_control (user_id, controlled, changed_at)
        VALUES (?, ?, ?)
        ON CONFLICT (user_id) DO UPDATE SET
          controlled = excluded.controlled,
          changed_at = MAX(excluded.changed_at, device_control.changed_at + 1)`,
      )
        .bind(c.get('controlUserId'), controlled ? 1 : 0, changedAt)
        .run()
      const row = await c.env.DB.prepare(
        `SELECT changed_at FROM device_control WHERE user_id = ?`,
      )
        .bind(c.get('controlUserId'))
        .first<{ changed_at: number }>()
      return c.json(
        { controlled, changedAt: row?.changed_at ?? changedAt },
        200,
      )
    },
  )
}
