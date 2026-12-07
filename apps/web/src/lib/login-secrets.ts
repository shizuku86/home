import type { LoginSecrets } from '@shizuku86/e2ee'
import { authClient } from './auth-client'
import { loadCrypto } from './crypto'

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

export class LoginError extends Error {
  constructor(
    readonly reason: 'passkey-required' | 'invalid' | 'rate-limited',
  ) {
    super(
      reason === 'passkey-required'
        ? 'Passkey が登録されているため、Passkey でログインしてください。'
        : reason === 'rate-limited'
          ? '試行が多すぎます。1分ほど待ってから、もう一度お試しください。'
          : 'メールアドレスまたはパスワードを確認してください。',
    )
  }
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
    throw new Error('ログインのパスワードが違います。')
  if (result.error)
    throw new Error('ログインのパスワードを確認できませんでした。')
  rememberLogin(user.id, secrets)
  return secrets
}

// Passkey unlock (docs/e2ee-design.md 2.6): a passkey login also asks the
// authenticator for its PRF output, which opens the keys wrapped for that
// passkey. Kept in memory (this tab only) like the password's secrets.

export interface PasskeyProof {
  credentialId: string
  prf: Uint8Array
}

let passkey: { userId: string; proof: PasskeyProof } | undefined

export function passkeyFor(userId: string) {
  return passkey?.userId === userId ? passkey.proof : undefined
}

export function forgetPasskey() {
  passkey = undefined
}

/**
 * Signs in with a passkey. Where the authenticator supports PRF, the tab
 * also keeps its output to open (or, once open, to wrap) the keys.
 */
export async function signInWithPasskey() {
  const { e2ee, sodium } = await loadCrypto()
  const salt = e2ee.passkeyPrfSalt(sodium)
  const result = await authClient.signIn.passkey({
    extensions: { prf: { eval: { first: salt } } },
    returnWebAuthnResponse: true,
  } as Parameters<typeof authClient.signIn.passkey>[0])
  if (result.error) return result
  const webauthn = (
    result as {
      webauthn?: {
        response: { id: string }
        clientExtensionResults: {
          prf?: { results?: { first?: BufferSource } }
        }
      }
    }
  ).webauthn
  const first = webauthn?.clientExtensionResults.prf?.results?.first
  const userId = (result.data as { user?: { id?: string } } | null)?.user?.id
  if (webauthn && first && userId) {
    const bytes =
      first instanceof ArrayBuffer
        ? new Uint8Array(first)
        : new Uint8Array(first.buffer, first.byteOffset, first.byteLength)
    if (bytes.length === 32)
      passkey = {
        userId,
        proof: { credentialId: webauthn.response.id, prf: bytes.slice() },
      }
  }
  return result
}
