import type { AuthBindings } from '../auth'
import { actingPersonaOf } from '../http/acting-persona'
import { createApiApp } from '../http/api-app'
import { isWrite, signedInUser } from '../http/signed-in-user'

export type SealedEnv = {
  Bindings: AuthBindings
  /** The signed-in user, and the persona the request acts as. */
  Variables: { sealedUserId: string; sealedPersonaId: string }
}

/**
 * An app of the audiences or items routes: for a signed-in user, acting as
 * one of their personas, never cached.
 */
export function createSealedApp() {
  const created = createApiApp<SealedEnv>()
  created.use('*', async (c, next) => {
    const user = await signedInUser(c, { write: isWrite(c) })
    if (user instanceof Response) return user
    c.set('sealedUserId', user.id)
    // Audiences belong to personas (docs/accounts-design.md 7.2).
    const persona = await actingPersonaOf(c, user.id)
    if (persona instanceof Response) return persona
    c.set('sealedPersonaId', persona)
    c.header('Cache-Control', 'no-store')
    return next()
  })
  return created
}

export type SealedApp = ReturnType<typeof createSealedApp>
