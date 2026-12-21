import { authClient } from '../auth-client'
import { loadCrypto } from '../crypto'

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
