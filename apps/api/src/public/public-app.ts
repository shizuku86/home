import { Hono } from 'hono'

import { actingPersonaOf } from '../http/acting-persona'
import { signedInUser } from '../http/signed-in-user'
import type { ApiBindings } from '../bindings'

export type PublicEnv = {
  Bindings: ApiBindings
  Variables: { publicUserId: string; publicPersonaId: string }
}

/** The public accounts' app: `/me/*` writes as the signed-in user. */
export function createPublicApp() {
  const publicApp = new Hono<PublicEnv>()

  // Writing: the web app only, for the user it was prepared for, as one of
  // the user's personas (as in profiles.ts).
  publicApp.use('/me/*', async (c, next) => {
    const user = await signedInUser(c, { write: true, webAppOnly: true })
    if (user instanceof Response) return user
    const persona = await actingPersonaOf(c, user.id)
    if (persona instanceof Response) return persona
    c.set('publicUserId', user.id)
    c.set('publicPersonaId', persona)
    return next()
  })
  return publicApp
}

export type PublicApp = ReturnType<typeof createPublicApp>
