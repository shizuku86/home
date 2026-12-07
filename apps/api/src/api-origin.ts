import type { AuthBindings } from './auth'

/** Where this API is served, for the URLs it hands out. */
export function apiOrigin(env: AuthBindings) {
  return env.API_ORIGIN ?? 'https://api.shizuku86.com'
}
