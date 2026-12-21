import { createRoute } from '@hono/zod-openapi'
import { controlErrors, controlResponse } from './control-app'
import type { ControlApp } from './control-app'

export function routeReadControl(controlApp: ControlApp) {
  controlApp.openapi(
    createRoute({
      method: 'get',
      path: '/',
      responses: { 200: controlResponse, ...controlErrors },
    }),
    async (c) => {
      const row = await c.env.DB.prepare(
        `SELECT controlled, changed_at FROM device_control WHERE user_id = ?`,
      )
        .bind(c.get('controlUserId'))
        .first<{ controlled: number; changed_at: number }>()
      return c.json(
        {
          controlled: row?.controlled === 1,
          changedAt: row?.changed_at ?? 0,
        },
        200,
      )
    },
  )
}
