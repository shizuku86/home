import { uuidBytes } from './canonical'
import { accountId, checkPublicKeys, fromBase64, toBase64 } from './account'
import type { WirePublicKey } from './account'
import {
  fingerprint,
  inviteProof,
  safetyNumber as safetyNumberFrom,
  verifyInviteProof,
} from './keys'
import { KeyKind } from './schemas'
import { CryptoFormatError, equalBytes } from './sodium'
import type { Sodium } from './sodium'

// Invites and verification links (docs/e2ee-design.md 4.1, 4.2). The person
// who invites (I) keeps the secret `s` in their vault and hands out a URL
// whose fragment carries `s` and the fingerprint `f` of their signing key.
// The server never sees the fragment. The invited person (N) checks I's key
// against `f`, and proves with `s` which keys are theirs; I checks that
// proof. Neither side trusts the keys the server hands over otherwise.

/** A person's public keys as pinned in the vault after a verification. */
export interface PinnedKey {
  keyVersion: string
  signingPublicKey: string
  receivingPublicKey: string
}

/** A new invite secret `s` (32 random bytes, 4.1 step 1). */
export function newInviteSecret(sodium: Sodium): string {
  return toBase64(sodium, sodium.randombytes_buf(32))
}

/** The URL fragment `s=…&f=…` (without `#`). */
export function inviteFragment(
  sodium: Sodium,
  secret: string,
  inviterSigningPublicKey: string,
): string {
  const fp = fingerprint(
    sodium,
    KeyKind.signing,
    fromBase64(sodium, inviterSigningPublicKey, 32),
  )
  fromBase64(sodium, secret, 32)
  return `s=${secret}&f=${toBase64(sodium, fp)}`
}

/** Reads `s` and `f` from a fragment, refusing anything malformed. */
export function parseInviteFragment(
  sodium: Sodium,
  fragment: string,
): { secret: string; inviterFingerprint: string } {
  const params = new URLSearchParams(fragment.replace(/^#/, ''))
  const secret = params.get('s') ?? ''
  const inviterFingerprint = params.get('f') ?? ''
  fromBase64(sodium, secret, 32)
  fromBase64(sodium, inviterFingerprint, 32)
  return { secret, inviterFingerprint }
}

/**
 * N's side (4.1 step 5): accepts I's keys only when their certificate is
 * valid for I and the signing key's fingerprint is the `f` from the URL.
 */
export function acceptInviter(
  sodium: Sodium,
  inviterAuthUserId: string,
  key: WirePublicKey,
  inviterFingerprint: string,
): PinnedKey {
  const checked = checkPublicKeys(
    sodium,
    accountId(sodium, inviterAuthUserId),
    key,
  )
  const fp = fingerprint(sodium, KeyKind.signing, checked.signingPublicKey)
  if (!equalBytes(fp, fromBase64(sodium, inviterFingerprint, 32)))
    throw new CryptoFormatError('inviter key does not match the link')
  return pinned(key)
}

function proofFields(
  sodium: Sodium,
  inviteId: string,
  inviterSigningPublicKey: string,
  inviteeAuthUserId: string,
  checked: ReturnType<typeof checkPublicKeys>,
) {
  return {
    inviteId: uuidBytes(inviteId),
    inviterSigningPublicKey: fromBase64(sodium, inviterSigningPublicKey, 32),
    inviteeUserId: accountId(sodium, inviteeAuthUserId),
    inviteeKeyVersion: checked.keyVersion,
    inviteeSigningPublicKey: checked.signingPublicKey,
    inviteeReceivingPublicKey: checked.receivingPublicKey,
  }
}

/** N's side (4.1 step 6): the proof that these are N's keys. */
export function makeInviteProof(
  sodium: Sodium,
  input: {
    inviteId: string
    secret: string
    inviterSigningPublicKey: string
    inviteeAuthUserId: string
    invitee: WirePublicKey
  },
): string {
  const checked = checkPublicKeys(
    sodium,
    accountId(sodium, input.inviteeAuthUserId),
    input.invitee,
  )
  return toBase64(
    sodium,
    inviteProof(
      sodium,
      fromBase64(sodium, input.secret, 32),
      proofFields(
        sodium,
        input.inviteId,
        input.inviterSigningPublicKey,
        input.inviteeAuthUserId,
        checked,
      ),
    ),
  )
}

/**
 * I's side (4.1 step 7): accepts N's keys only when their certificate is
 * valid for N and the proof, made with `s`, names exactly these keys.
 */
export function acceptInvitee(
  sodium: Sodium,
  input: {
    inviteId: string
    secret: string
    inviterSigningPublicKey: string
    inviteeAuthUserId: string
    invitee: WirePublicKey
    proof: string
  },
): PinnedKey {
  const checked = checkPublicKeys(
    sodium,
    accountId(sodium, input.inviteeAuthUserId),
    input.invitee,
  )
  const ok = verifyInviteProof(
    sodium,
    fromBase64(sodium, input.secret, 32),
    proofFields(
      sodium,
      input.inviteId,
      input.inviterSigningPublicKey,
      input.inviteeAuthUserId,
      checked,
    ),
    fromBase64(sodium, input.proof),
  )
  if (!ok) throw new CryptoFormatError('invite proof does not match')
  return pinned(input.invitee)
}

function pinned(key: WirePublicKey): PinnedKey {
  return {
    keyVersion: key.keyVersion,
    signingPublicKey: key.signingPublicKey,
    receivingPublicKey: key.receivingPublicKey,
  }
}

/** The 60-digit safety number of two pinned or own signing keys (4.2). */
export function safetyNumberOf(
  sodium: Sodium,
  ownSigningPublicKey: string,
  theirSigningPublicKey: string,
): string {
  const fp = (key: string) =>
    fingerprint(sodium, KeyKind.signing, fromBase64(sodium, key, 32))
  return safetyNumberFrom(fp(ownSigningPublicKey), fp(theirSigningPublicKey))
}
