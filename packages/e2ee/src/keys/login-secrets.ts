import type { Sodium } from '../sodium'
import { PASSWORD_KDF, derivePasswordKey } from './password-kdf'
import { deriveSubkey } from './subkeys'
import type { KdfPurpose } from './subkeys'

/** Domain of the login salt (2.5): one per normalised e-mail address. */
const LOGIN_SALT_DOMAIN = 'shizuku86-home login v1\n'

/** The e-mail address as the login salt uses it. */
export function normalizeLoginEmail(email: string): string {
  return email.trim().toLowerCase()
}

export interface LoginSecrets {
  /**
   * Sent to the server as the login password instead of the password: it
   * proves the password without revealing it or `unlock`.
   */
  auth: string
  /**
   * Opens the account's password row in place of a separate master
   * password. Never leaves the browser.
   */
  unlock: string
}

/**
 * Splits the login password into what the server checks and what opens the
 * keys (docs/e2ee-design.md 2.5): Argon2id over the password, salted by
 * the e-mail address, then two independent subkeys.
 */
export function deriveLoginSecrets(
  sodium: Sodium,
  email: string,
  password: string,
): LoginSecrets {
  const salt = sodium.crypto_generichash(
    16,
    new TextEncoder().encode(LOGIN_SALT_DOMAIN + normalizeLoginEmail(email)),
    null,
  )
  const seed = derivePasswordKey(
    sodium,
    password,
    salt,
    PASSWORD_KDF.opslimit,
    PASSWORD_KDF.memlimit,
  )
  const text = (purpose: KdfPurpose) =>
    sodium.to_base64(
      deriveSubkey(sodium, seed, purpose),
      sodium.base64_variants.URLSAFE_NO_PADDING,
    )
  const secrets = { auth: text('loginAuth'), unlock: text('loginUnlock') }
  seed.fill(0)
  return secrets
}
