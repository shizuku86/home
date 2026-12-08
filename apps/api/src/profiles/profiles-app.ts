import { Hono } from 'hono'
import { actingPersonaOf } from '../http/acting-persona'
import { isWrite, signedInUser } from '../http/signed-in-user'
import type { ApiBindings } from '../bindings'

type ProfilesEnv = {
  Bindings: ApiBindings
  Variables: { profileUserId: string; profilePersonaId: string }
}

/**
 * The profiles app: the signed-in user's, as the persona they act as. Not
 * OpenAPI routes, as icons go in and out as bytes (like blobs and spaces).
 */
export function createProfilesApp() {
  const profilesApp = new Hono<ProfilesEnv>()
  profilesApp.use('*', async (c, next) => {
    // Only the web app changes a profile, for the user it prepared it for.
    const user = await signedInUser(c, { write: isWrite(c), webAppOnly: true })
    if (user instanceof Response) return user
    const persona = await actingPersonaOf(c, user.id)
    if (persona instanceof Response) return persona
    c.set('profileUserId', user.id)
    c.set('profilePersonaId', persona)
    return next()
  })
  return profilesApp
}

export type ProfilesApp = ReturnType<typeof createProfilesApp>
