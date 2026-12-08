import { z } from '@hono/zod-openapi'
import type { AuthBindings } from '../auth'
import { actingPersonaOf } from '../http/acting-persona'
import { createApiApp } from '../http/api-app'
import { errorResponse } from '../http/openapi-responses'
import { isWrite, signedInUser } from '../http/signed-in-user'
import { ACCEPTED, ASKED } from './follow-status'

export const errors = {
  400: errorResponse('Invalid request'),
  401: errorResponse('Unauthorized'),
  404: errorResponse('Not found'),
  409: errorResponse('The signed-in user changed'),
}
export const userId = z.string().min(1).max(64)
export const relation = z.enum(['none', 'asked', 'accepted'])

export const statusName = (status: number | null): z.infer<typeof relation> =>
  status === ACCEPTED ? 'accepted' : status === ASKED ? 'asked' : 'none'

/**
 * `followUserId` is the persona the request acts as (follows are between
 * personas, docs/accounts-design.md 6.1); `followOwnerId` is the user.
 */
type FollowsEnv = {
  Bindings: AuthBindings
  Variables: { followUserId: string; followOwnerId: string }
}

/** The follows app: the signed-in user's, as the persona they act as, never cached. */
export function createFollowsApp() {
  const followsApp = createApiApp<FollowsEnv>()
  followsApp.use('*', async (c, next) => {
    const user = await signedInUser(c, { write: isWrite(c) })
    if (user instanceof Response) return user
    const persona = await actingPersonaOf(c, user.id)
    if (persona instanceof Response) return persona
    c.set('followUserId', persona)
    c.set('followOwnerId', user.id)
    c.header('Cache-Control', 'no-store')
    return next()
  })
  return followsApp
}

export type FollowsApp = ReturnType<typeof createFollowsApp>
