import type { AuthBindings } from './auth'

/** What the API Worker is given: the auth settings and the private bucket. */
export type ApiBindings = AuthBindings & { MEDIA: R2Bucket }
