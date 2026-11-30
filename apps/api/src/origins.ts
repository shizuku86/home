import type { AuthBindings } from './auth'

const defaultWebOrigin = 'https://home.shizuku86.com'

/** The web app's origins, the only pages allowed to change data. */
export function trustedOrigins(env?: Pick<AuthBindings, 'WEB_ORIGIN'>) {
  return ['http://localhost:3000', env?.WEB_ORIGIN ?? defaultWebOrigin]
}
