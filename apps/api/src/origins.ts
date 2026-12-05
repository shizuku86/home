import type { AuthBindings } from './auth'

const defaultWebOrigin = 'https://home.shizuku86.com'
const localWebOrigin = 'http://localhost:3000'

/**
 * The web app's origins, the only pages allowed to change data. The local
 * development server counts only outside production and staging: there a
 * page on someone's own machine is not the web app.
 */
export function trustedOrigins(
  env?: Pick<AuthBindings, 'WEB_ORIGIN' | 'ENVIRONMENT'>,
) {
  const deployed =
    env?.ENVIRONMENT === 'production' || env?.ENVIRONMENT === 'staging'
  const webOrigin = env?.WEB_ORIGIN ?? defaultWebOrigin
  return deployed || webOrigin === localWebOrigin
    ? [webOrigin]
    : [localWebOrigin, webOrigin]
}
