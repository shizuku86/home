import type { AuthBindings } from './auth'

/**
 * What the API Worker is given: the auth settings, the private bucket, and
 * the APNs key (secrets; absent outside production, where nothing is sent).
 */
export type ApiBindings = AuthBindings & {
  MEDIA: R2Bucket
  APNS_PRIVATE_KEY?: string
  APNS_KEY_ID?: string
}
