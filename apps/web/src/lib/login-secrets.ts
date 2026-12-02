import type { LoginSecrets } from '@shizuku86/e2ee'
import { apiOrigin, authClient } from './auth-client'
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

/**
 * Whether the account still takes the password itself (made before 2.5).
 * Unknown (offline, an older API): no, so the password is not sent.
 */
async function isLegacy(email: string) {
  try {
    const response = await fetch(`${apiOrigin}/api/v1/login-scheme`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: email.trim().toLowerCase() }),
    })
    if (!response.ok) return false
    return ((await response.json()) as { legacy: boolean }).legacy
  } catch {
    return false
  }
}

export async function markDerived(userId: string) {
  await fetch(`${apiOrigin}/api/v1/login-scheme/derived`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'X-Expected-User': userId },
  }).catch(() => undefined)
}

/** Moves an account that still takes the password itself to the derived value. */
async function moveToDerived(
  userId: string,
  password: string,
  secrets: LoginSecrets,
) {
  const moved = await authClient.changePassword({
    currentPassword: password,
    newPassword: secrets.auth,
    revokeOtherSessions: false,
  })
  if (!moved.error) await markDerived(userId)
  return !moved.error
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
  const [secrets, legacy] = await Promise.all([
    deriveLogin(email, password),
    isLegacy(email),
  ])
  // Always the derived value first: should the record of a finished move
  // be missing, the password itself is still not sent.
  const result = await authClient.signIn.email({
    email,
    password: secrets.auth,
  })
  if (result.data) {
    if (legacy) await markDerived(result.data.user.id)
    rememberLogin(result.data.user.id, secrets)
    return
  }
  if (!legacy || result.error.status !== 401) throw loginError(result.error)
  // Once only: this account's server still checks the password itself.
  const old = await authClient.signIn.email({ email, password })
  if (old.error) throw loginError(old.error)
  await moveToDerived(old.data.user.id, password, secrets)
  rememberLogin(old.data.user.id, secrets)
}

/**
 * Checks the login password of the signed-in user (signed in with a
 * passkey, say) before the keys are wrapped with it, moving an older
 * account to the derived value on the way. Throws when it is wrong.
 */
export async function confirmLoginPassword(
  user: { id: string; email: string },
  password: string,
) {
  const [secrets, legacy] = await Promise.all([
    deriveLogin(user.email, password),
    isLegacy(user.email),
  ])
  // The derived value first, as when signing in. Rewriting the same value
  // is how the server confirms it without a separate endpoint.
  const result = await authClient.changePassword({
    currentPassword: secrets.auth,
    newPassword: secrets.auth,
    revokeOtherSessions: false,
  })
  if (result.error?.status === 429) throw new LoginError('rate-limited')
  // Only a refused password falls back; any other failure stops here, so
  // the password itself is not sent because of an outage.
  const refused = result.error?.code === 'INVALID_PASSWORD'
  if (result.error && !refused)
    throw new Error('ログインのパスワードを確認できませんでした。')
  let confirmed = !result.error
  if (confirmed && legacy) await markDerived(user.id)
  if (!confirmed && legacy)
    confirmed = await moveToDerived(user.id, password, secrets)
  if (!confirmed) throw new Error('ログインのパスワードが違います。')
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
