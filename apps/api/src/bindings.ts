import type { AuthBindings } from './auth'

/**
 * What the API Worker is given: the auth settings, the private bucket, the
 * APNs key (secrets; absent outside production, where nothing is sent), and
 * the AI services' keys (secrets; a service without its key is not offered).
 */
export type ApiBindings = AuthBindings & {
  MEDIA: R2Bucket
  APNS_PRIVATE_KEY?: string
  APNS_KEY_ID?: string
  ANTHROPIC_API_KEY?: string
  OPENAI_API_KEY?: string
}
