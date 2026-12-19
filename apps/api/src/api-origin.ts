import type { AuthBindings } from './auth'

/**
 * Where browsers reach this API, for the URLs it hands out. Deployed, that
 * is the web app's origin, which hands /api/* to this Worker
 * (apps/web/src/worker.ts): the session cookie then stays with that host.
 */
export function apiOrigin(
  env: Partial<Pick<AuthBindings, 'API_ORIGIN' | 'ENVIRONMENT'>>,
) {
  return (
    env.API_ORIGIN ??
    (env.ENVIRONMENT === 'production'
      ? 'https://home.shizuku86.com'
      : 'http://localhost:8787')
  )
}
