import { createRoute, z } from '@hono/zod-openapi'
import { body } from '../http/openapi-responses'
import { sendControlPush } from './control-push'
import type { ControlNow } from './control-push'
import type { ApiBindings } from '../bindings'
import { controlErrors, controlResponse } from './control-app'
import type { ControlApp } from './control-app'
import { inBackground } from './in-background'

function tell(
  c: {
    env: ApiBindings
    executionCtx: { waitUntil: (p: Promise<unknown>) => void }
  },
  userId: string,
  now: ControlNow,
) {
  inBackground(c, sendControlPush(c.env, userId, now))
}

export function routePutControl(controlApp: ControlApp) {
  controlApp.openapi(
    createRoute({
      method: 'put',
      path: '/',
      request: body(
        z
          .object({
            controlled: z.boolean(),
            // 解除する on a device's covering screen: free only the hold it
            // covered for, not a newer 制御する pressed meanwhile. With
            // `controlled`: hold only if nothing was pressed since (0:
            // never), and say whether it did (docs/reading.md).
            ifChangedAt: z.number().int().optional(),
          })
          .strict(),
      ),
      responses: { 200: controlResponse, ...controlErrors },
    }),
    async (c) => {
      const { controlled, ifChangedAt } = c.req.valid('json')
      const me = c.get('controlUserId')
      if (ifChangedAt !== undefined) {
        // The row as this wrote it: a press just after is not taken for it.
        const written = await (
          controlled
            ? c.env.DB.prepare(
                `INSERT INTO device_control (user_id, controlled, changed_at)
                SELECT ?1, 1, ?2 WHERE ?3 = 0 OR EXISTS (
                  SELECT 1 FROM device_control WHERE user_id = ?1)
                ON CONFLICT (user_id) DO UPDATE SET
                  controlled = 1,
                  changed_at = MAX(excluded.changed_at, device_control.changed_at + 1)
                WHERE device_control.changed_at = ?3
                RETURNING controlled, changed_at`,
              ).bind(me, Date.now(), ifChangedAt)
            : c.env.DB.prepare(
                `UPDATE device_control SET controlled = 0, changed_at = changed_at + 1
                WHERE user_id = ? AND controlled = 1 AND changed_at = ?
                RETURNING controlled, changed_at`,
              ).bind(me, ifChangedAt)
        ).first<{ controlled: number; changed_at: number }>()
        const made = written !== null
        const row =
          written ??
          (await c.env.DB.prepare(
            `SELECT controlled, changed_at FROM device_control WHERE user_id = ?`,
          )
            .bind(me)
            .first<{ controlled: number; changed_at: number }>())
        const now = {
          controlled: row?.controlled === 1,
          changedAt: row?.changed_at ?? 0,
        }
        if (made) tell(c, me, now)
        return c.json(controlled ? { ...now, made } : now, 200)
      }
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
        .bind(me, controlled ? 1 : 0, changedAt)
        .run()
      const row = await c.env.DB.prepare(
        `SELECT changed_at FROM device_control WHERE user_id = ?`,
      )
        .bind(me)
        .first<{ changed_at: number }>()
      const now = { controlled, changedAt: row?.changed_at ?? changedAt }
      tell(c, me, now)
      return c.json(now, 200)
    },
  )
}
