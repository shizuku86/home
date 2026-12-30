import { z } from '@hono/zod-openapi'
import { createApiApp } from '../http/api-app'
import { errorResponse, json } from '../http/openapi-responses'
import { isWrite, signedInUser } from '../http/signed-in-user'
import type { ApiBindings } from '../bindings'

type ControlEnv = {
  Bindings: ApiBindings
  Variables: { controlUserId: string }
}

export const controlErrors = {
  400: errorResponse('Invalid request'),
  401: errorResponse('Unauthorized'),
  403: errorResponse('Forbidden'),
  409: errorResponse('Conflict'),
}

/** Whether the devices are held, and since when (ms; 0: never set). */
export const controlSchema = z.object({
  controlled: z.boolean(),
  changedAt: z.number().int(),
  /** Asked to hold only if unchanged (`ifChangedAt`): whether it did. */
  made: z.boolean().optional(),
})

export const controlResponse = json(controlSchema, 'The devices’ hold now')

/** The control app: the signed-in user's own, never cached. */
export function createControlApp() {
  const controlApp = createApiApp<ControlEnv>()
  controlApp.use('*', async (c, next) => {
    // Only the web app holds and frees the devices (the apps open it).
    const user = await signedInUser(c, { write: isWrite(c), webAppOnly: true })
    if (user instanceof Response) return user
    c.set('controlUserId', user.id)
    c.header('Cache-Control', 'no-store')
    return next()
  })
  return controlApp
}

export type ControlApp = ReturnType<typeof createControlApp>
