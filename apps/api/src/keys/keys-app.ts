import type { AuthBindings } from '../auth'
import { createApiApp } from '../http/api-app'
import { isWrite, signedInUser } from '../http/signed-in-user'

/** The keys routes: for the signed-in user only, never cached. */
export function createKeysApp() {
  const app = createApiApp<{
    Bindings: AuthBindings
    Variables: { keysUserId: string }
  }>()
  app.use('*', async (c, next) => {
    // A write names the user it was prepared for: one user's keys never land
    // on another account.
    const user = await signedInUser(c, { write: isWrite(c) })
    if (user instanceof Response) return user
    c.set('keysUserId', user.id)
    // Key material is never cached by the browser or a proxy.
    c.header('Cache-Control', 'no-store')
    return next()
  })
  return app
}

export type KeysApp = ReturnType<typeof createKeysApp>
