import { z } from '@hono/zod-openapi'
import { createApiApp } from '../http/api-app'
import { errorResponse } from '../http/openapi-responses'
import { isWrite, signedInUser } from '../http/signed-in-user'
import type { ApiBindings } from '../bindings'
import { handlePattern } from './persona-rules'

type PersonasEnv = {
  Bindings: ApiBindings
  Variables: { personasUserId: string }
}

export const personaErrors = {
  400: errorResponse('Invalid request'),
  401: errorResponse('Unauthorized'),
  403: errorResponse('Forbidden'),
  404: errorResponse('Not found'),
  409: errorResponse('Conflict'),
}

export const uuid = z
  .string()
  .regex(
    /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
  )
export const handle = z.string().regex(handlePattern)
export const personaIdParam = z.object({ id: z.string().min(1).max(64) })

/** The personas app: the signed-in user's, through the web app, never cached. */
export function createPersonasApp() {
  const personasApp = createApiApp<PersonasEnv>()
  personasApp.use('*', async (c, next) => {
    // Only the web app changes personas, for the user it prepared it for.
    const user = await signedInUser(c, { write: isWrite(c), webAppOnly: true })
    if (user instanceof Response) return user
    c.set('personasUserId', user.id)
    c.header('Cache-Control', 'no-store')
    return next()
  })
  return personasApp
}

export type PersonasApp = ReturnType<typeof createPersonasApp>
