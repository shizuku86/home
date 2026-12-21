import { useEffect } from 'react'
import type { RefObject } from 'react'
import type { BundleSecrets, WireAccount } from '@shizuku86/e2ee'

import { loadCrypto } from '../crypto'
import { passkeyFor } from '../login/passkey-login'
import type { KeyringStatus } from './keyring-types'
import type { Operation, UserGeneration } from './user-generation'

/**
 * Signed in with a passkey that does not wrap the keys yet: once they are
 * open (by the password, or kept on this device), let it wrap them, so the
 * next passkey login opens them anywhere (2.6). `wraps` is the passkey
 * known to wrap the open keys.
 */
export function usePasskeyWrap({
  status,
  authUserId,
  account,
  secrets,
  wraps,
  generation,
  write,
}: {
  status: KeyringStatus
  authUserId: string | undefined
  account: WireAccount | undefined
  secrets: RefObject<BundleSecrets | undefined>
  wraps: RefObject<string | undefined>
  generation: UserGeneration
  write: (
    op: Operation,
    path: string,
    method: string,
    body: unknown,
  ) => Promise<void>
}) {
  useEffect(() => {
    if (status !== 'unlocked' || !authUserId || !account) return
    const proof = passkeyFor(authUserId)
    const held = secrets.current
    if (!proof || !held || wraps.current === proof.credentialId) return
    wraps.current = proof.credentialId
    const op = generation.begin(authUserId)
    void loadCrypto()
      .then(({ e2ee, sodium }) =>
        write(
          op,
          `/me/passkey/${encodeURIComponent(proof.credentialId)}`,
          'PUT',
          e2ee.sealForPasskey(sodium, held, proof.credentialId, proof.prf),
        ),
      )
      .catch(() => {
        // Tried again on the next passkey login.
        if (wraps.current === proof.credentialId) wraps.current = undefined
      })
  }, [status, authUserId, account, secrets, wraps, generation, write])
}
