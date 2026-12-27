import { createApiApp } from '../http/api-app'
import { errorResponse } from '../http/openapi-responses'
import { isWrite, signedInUser } from '../http/signed-in-user'
import type { ApiBindings } from '../bindings'

type ConsultEnv = {
  Bindings: ApiBindings
  Variables: { consultUserId: string }
}

export const consultErrors = {
  400: errorResponse('Invalid request'),
  401: errorResponse('Unauthorized'),
  403: errorResponse('Forbidden'),
  409: errorResponse('Conflict'),
}

/** The consult app: the signed-in user's own, only from the web app. */
export function createConsultApp() {
  const consultApp = createApiApp<ConsultEnv>()
  consultApp.use('*', async (c, next) => {
    const user = await signedInUser(c, { write: isWrite(c), webAppOnly: true })
    if (user instanceof Response) return user
    c.set('consultUserId', user.id)
    c.header('Cache-Control', 'no-store')
    return next()
  })
  return consultApp
}

export type ConsultApp = ReturnType<typeof createConsultApp>
