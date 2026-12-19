import { apiOrigin } from '../api-origin'
import type { AuthBindings } from '../auth'

/**
 * Whether a session may be made by this request. Deployed, only on the
 * origin the web app reaches the API on (API_ORIGIN, the web app's own):
 * the `__Host-` cookie then lands on that host alone. Signing in on the
 * API's own host (api.shizuku86.com) would leave a session cookie there.
 * Local development and tests have one host per server.
 */
export function makesSessionsHere(
  env: Partial<Pick<AuthBindings, 'API_ORIGIN' | 'ENVIRONMENT'>> | undefined,
  url: string,
) {
  const deployed =
    env?.ENVIRONMENT === 'production' || env?.ENVIRONMENT === 'staging'
  return !deployed || new URL(url).origin === apiOrigin(env)
}
