import type { LoginSecrets } from '@shizuku86/e2ee'
import { authClient } from '../auth-client'
import { loadCrypto } from '../crypto'
import { LoginError } from './login-error'

import { textOf } from '../text/text'
import loginText from '../../text/login.gen'

const say = textOf(loginText)
// The login password also opens the keys (docs/e2ee-design.md 2.5). The
// browser derives two values from it: one is sent as the login password,
// the other opens the keys and never leaves the browser. The server sees
// neither the password nor the second value.

let remembered: { userId: string; secrets: LoginSecrets } | undefined

/**
 * Kept in memory (this tab only) from a password login or sign-up until
 * the keys use it: they open without asking for the password again.
 */
export function rememberLogin(userId: string, secrets: LoginSecrets) {
  remembered = { userId, secrets }
}

/** The secrets from this tab's own password login as `userId`, if any. */
export function loginFor(userId: string) {
  return remembered?.userId === userId ? remembered.secrets : undefined
}

export function forgetLogin() {
  remembered = undefined
}

export async function deriveLogin(email: string, password: string) {
  const { e2ee, sodium } = await loadCrypto()
  return e2ee.deriveLoginSecrets(sodium, email, password)
}

function loginError(error: { status: number; message?: string }) {
  if (error.message === 'PASSKEY_REQUIRED')
    return new LoginError('passkey-required')
  if (error.status === 429) return new LoginError('rate-limited')
  return new LoginError('invalid')
}

/** Signs in with the login password; the keys then open without asking. */
export async function signInWithPassword(email: string, password: string) {
  const secrets = await deriveLogin(email, password)
  const result = await authClient.signIn.email({
    email,
    password: secrets.auth,
  })
  if (result.error) throw loginError(result.error)
  rememberLogin(result.data.user.id, secrets)
}

/**
 * Checks the login password of the signed-in user (signed in with a
 * passkey, say) before the keys are wrapped with it. Throws when it is
 * wrong.
 */
export async function confirmLoginPassword(
  user: { id: string; email: string },
  password: string,
) {
  const secrets = await deriveLogin(user.email, password)
  // Rewriting the same value is how the server confirms it without a
  // separate endpoint.
  const result = await authClient.changePassword({
    currentPassword: secrets.auth,
    newPassword: secrets.auth,
    revokeOtherSessions: false,
  })
  if (result.error?.status === 429) throw new LoginError('rate-limited')
  if (result.error?.code === 'INVALID_PASSWORD')
    throw new Error(say('password-login.error'))
  if (result.error) throw new Error(say('password-login.error-2'))
  rememberLogin(user.id, secrets)
  return secrets
}
