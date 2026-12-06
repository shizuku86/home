import { accountId, fromBase64, toBase64 } from './account'
import type { WirePublicKey } from './account'
import { accountKeys, signCanonical } from './keys'
import { userKeySchema } from './schemas'
import type { Sodium } from './sodium'

// Personas (docs/accounts-design.md 3.2): each persona after the first has
// keys of its own, so that other users cannot link two personas by their
// public keys. The secrets are kept in the user's vault, under `personas`,
// with the audiences the persona owns; the people pinned (`contacts`) are
// the user's, shared by every persona.

/** What the vault keeps for one persona. */
export interface PersonaEntry {
  signingSeed: string
  receivingSecretKey: string
  signingPublicKey: string
  /** As in the user's vault: the audiences the persona owns. */
  audiences?: Record<string, { keys: Record<string, string> }>
  followersAudience?: string
  privateAudience?: string
}

type VaultContents = { schema: number; [key: string]: unknown }

/** The vault fields that are each persona's own; the rest is shared. */
const personaFields = ['audiences', 'followersAudience', 'privateAudience']

/**
 * New keys for the persona `personaId`: the entry to keep in the vault, and
 * the public keys with their self-signed certificate (A.2 user-key) for
 * the server.
 */
export function createPersonaKeys(
  sodium: Sodium,
  personaId: string,
  now: Date,
): { entry: PersonaEntry; wire: WirePublicKey } {
  const signingSeed = sodium.randombytes_buf(32)
  const receivingSecretKey = sodium.randombytes_buf(32)
  const keys = accountKeys(sodium, signingSeed, receivingSecretKey)
  const createdAt = BigInt(Math.floor(now.getTime() / 1000))
  const signature = signCanonical(
    sodium,
    userKeySchema,
    {
      userId: accountId(sodium, personaId),
      keyVersion: 1n,
      signingPublicKey: keys.signingPublicKey,
      receivingPublicKey: keys.receivingPublicKey,
      createdAt,
    },
    keys.signingSecretKey,
  )
  const signingPublicKey = toBase64(sodium, keys.signingPublicKey)
  return {
    entry: {
      signingSeed: toBase64(sodium, signingSeed),
      receivingSecretKey: toBase64(sodium, receivingSecretKey),
      signingPublicKey,
    },
    wire: {
      keyVersion: '1',
      signingPublicKey,
      receivingPublicKey: toBase64(sodium, keys.receivingPublicKey),
      createdAt: createdAt.toString(),
      signature: toBase64(sodium, signature),
    },
  }
}

/** The persona's secrets, as `createStore` takes them. */
export function personaSecrets(sodium: Sodium, entry: PersonaEntry) {
  return {
    signingSeed: fromBase64(sodium, entry.signingSeed, 32),
    receivingSecretKey: fromBase64(sodium, entry.receivingSecretKey, 32),
  }
}

/** The persona's entry in the vault, or undefined. */
export function personaEntry(
  vault: VaultContents,
  personaId: string,
): PersonaEntry | undefined {
  const personas = vault.personas as Record<string, PersonaEntry> | undefined
  return personas?.[personaId]
}

/**
 * The vault as the persona's store sees it: the shared fields, with the
 * persona's own fields in place of the user's.
 */
export function personaVaultView(
  vault: VaultContents,
  personaId: string,
): VaultContents {
  const entry = personaEntry(vault, personaId)
  if (!entry) throw new Error('the persona is not in the vault')
  const view: VaultContents = { ...vault }
  delete view.personas
  for (const field of personaFields) {
    delete view[field]
    const value = (entry as unknown as Record<string, unknown>)[field]
    if (value !== undefined) view[field] = value
  }
  return view
}

/**
 * Puts a view the persona's store changed back into the vault: the
 * persona's own fields into its entry, the shared ones in place.
 */
export function mergePersonaVault(
  vault: VaultContents,
  personaId: string,
  view: VaultContents,
): VaultContents {
  const entry = personaEntry(vault, personaId)
  if (!entry) throw new Error('the persona is not in the vault')
  const next: VaultContents = { ...vault }
  const own: Record<string, unknown> = { ...entry }
  for (const [field, value] of Object.entries(view)) {
    if (field === 'personas') continue
    if (personaFields.includes(field)) own[field] = value
    else next[field] = value
  }
  for (const field of personaFields) if (!(field in view)) delete own[field]
  next.personas = {
    ...(vault.personas as Record<string, PersonaEntry>),
    [personaId]: own as unknown as PersonaEntry,
  }
  return next
}
