import { createRoute, z } from '@hono/zod-openapi'
import { body, okResponse } from '../http/openapi-responses'
import { controlErrors } from './control-app'
import type { ControlApp } from './control-app'
import { inBackground } from './in-background'
import { sendSleepPush } from './sleep-push'

export function routePutSleep(controlApp: ControlApp) {
  controlApp.openapi(
    createRoute({
      method: 'put',
      path: '/sleep',
      request: body(
        z
          .object({
            asleep: z.boolean(),
            at: z.number().int().nonnegative(),
          })
          .strict(),
      ),
      responses: { 200: okResponse, ...controlErrors },
    }),
    (c) => {
      const { asleep, at } = c.req.valid('json')
      // Passed on, never kept (sleep-push.ts).
      inBackground(
        c,
        sendSleepPush(c.env, c.get('controlUserId'), {
          asleep,
          at,
          changedAt: Date.now(),
        }),
      )
      return c.json({ ok: true as const }, 200)
    },
  )
}
