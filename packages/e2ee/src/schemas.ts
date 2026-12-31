import {
  bytes32Type,
  bytesType,
  enumType,
  idType,
  listType,
  structType,
  u64Type,
} from './canonical'
import type { Schema } from './canonical'

// Field tables of docs/e2ee-design.md appendix A.2 and A.4. The order of the
// fields is the wire order. Codes are never reused.

export const KeyKind = { signing: 1, receiving: 2 } as const
export const ItemKind = {
  book: 1,
  readingNote: 2,
  photo: 3,
  meal: 4,
  cooking: 5,
  sleep: 6,
  trackedItem: 7,
  sleepSettings: 8,
  nightEvent: 9,
  nightSettings: 10,
  weight: 11,
  routine: 12,
  routineDay: 13,
  cleaning: 14,
  cleaningDay: 15,
  post: 16,
  quote: 17,
  calendarEvent: 18,
  foodItem: 19,
  walk: 20,
  reading: 21,
} as const
export const ItemState = { live: 1, deleted: 2 } as const
export const BundleKind = { password: 1, recovery: 2 } as const
export const KdfAlgorithm = { argon2id13: 1, none: 2 } as const

const keyKindType = enumType(Object.values(KeyKind))
const itemKindType = enumType(Object.values(ItemKind))
const itemStateType = enumType(Object.values(ItemState))

/** Turns a Better Auth user ID (a string) into the 16-byte `id` of A.1. */
export const userIdSchema: Schema = {
  purpose: 'shizuku86/user-id/v1',
  fields: [{ name: 'authUserId', type: { kind: 'str', maxBytes: 255 } }],
}

export const fingerprintSchema: Schema = {
  purpose: 'shizuku86/fingerprint/v1',
  fields: [
    { name: 'kind', type: keyKindType },
    { name: 'publicKey', type: bytes32Type },
  ],
}

export const userKeySchema: Schema = {
  purpose: 'shizuku86/user-key/v1',
  fields: [
    { name: 'userId', type: idType },
    { name: 'keyVersion', type: u64Type },
    { name: 'signingPublicKey', type: bytes32Type },
    { name: 'receivingPublicKey', type: bytes32Type },
    { name: 'createdAt', type: u64Type },
  ],
}

export const inviteSchema: Schema = {
  purpose: 'shizuku86/invite/v1',
  fields: [
    { name: 'inviteId', type: idType },
    { name: 'inviterSigningPublicKey', type: bytes32Type },
    { name: 'inviteeUserId', type: idType },
    { name: 'inviteeKeyVersion', type: u64Type },
    { name: 'inviteeSigningPublicKey', type: bytes32Type },
    { name: 'inviteeReceivingPublicKey', type: bytes32Type },
  ],
}

export const audienceSchema: Schema = {
  purpose: 'shizuku86/audience/v1',
  fields: [
    { name: 'audienceId', type: idType },
    { name: 'ownerId', type: idType },
    { name: 'ownerSigningFingerprint', type: bytes32Type },
    { name: 'version', type: u64Type },
    { name: 'writeEpoch', type: u64Type },
    { name: 'readableEpochs', type: listType(u64Type, 2) },
    {
      name: 'members',
      type: listType(
        structType([
          { name: 'userId', type: idType },
          { name: 'signingFingerprint', type: bytes32Type },
          { name: 'receivingFingerprint', type: bytes32Type },
        ]),
        64,
      ),
    },
  ],
}

export const audienceKeySchema: Schema = {
  purpose: 'shizuku86/audience-key/v1',
  fields: [
    { name: 'audienceId', type: idType },
    { name: 'ownerId', type: idType },
    { name: 'ownerSigningFingerprint', type: bytes32Type },
    { name: 'epoch', type: u64Type },
    { name: 'recipientId', type: idType },
    { name: 'recipientReceivingFingerprint', type: bytes32Type },
    { name: 'wrappedKeyHash', type: bytes32Type },
  ],
}

export const audienceKeyPlainSchema: Schema = {
  purpose: 'shizuku86/audience-key-plain/v1',
  fields: [
    { name: 'audienceId', type: idType },
    { name: 'epoch', type: u64Type },
    { name: 'audienceKey', type: bytes32Type },
  ],
}

const itemWrapFields = [
  { name: 'itemId', type: idType },
  { name: 'ownerId', type: idType },
  { name: 'kind', type: itemKindType },
  { name: 'state', type: itemStateType },
  { name: 'audienceId', type: idType },
  { name: 'epoch', type: u64Type },
  { name: 'version', type: u64Type },
  { name: 'contentId', type: idType },
] as const

export const itemWrapSchema: Schema = {
  purpose: 'shizuku86/item-wrap/v1',
  fields: itemWrapFields,
}

export const itemContentSchema: Schema = {
  purpose: 'shizuku86/item-content/v1',
  fields: [
    { name: 'itemId', type: idType },
    { name: 'ownerId', type: idType },
    { name: 'kind', type: itemKindType },
    { name: 'state', type: itemStateType },
    { name: 'contentId', type: idType },
  ],
}

export const itemRowSchema: Schema = {
  purpose: 'shizuku86/item-row/v1',
  fields: [
    ...itemWrapFields,
    { name: 'wrapNonce', type: bytesType(24) },
    { name: 'wrappedDataKey', type: bytesType(48) },
    { name: 'contentNonce', type: bytesType(24) },
    { name: 'contentHash', type: bytes32Type },
  ],
}

const indexHeaderFields = [
  { name: 'ownerId', type: idType },
  { name: 'audienceId', type: idType },
  { name: 'epoch', type: u64Type },
  { name: 'indexVersion', type: u64Type },
] as const

export const indexHeaderSchema: Schema = {
  purpose: 'shizuku86/index/v1',
  fields: indexHeaderFields,
}

export const indexBodySchema: Schema = {
  purpose: 'shizuku86/index-body/v1',
  fields: [
    {
      name: 'entries',
      type: listType(
        structType([
          { name: 'itemId', type: idType },
          { name: 'itemVersion', type: u64Type },
          { name: 'state', type: itemStateType },
          { name: 'rowHash', type: bytes32Type },
        ]),
        100_000,
      ),
    },
  ],
  maxBytes: 8 * 1024 * 1024,
}

export const indexSignatureSchema: Schema = {
  purpose: 'shizuku86/index-sig/v1',
  fields: [...indexHeaderFields, { name: 'bodyHash', type: bytes32Type }],
}

export const revokeSchema: Schema = {
  purpose: 'shizuku86/revoke/v1',
  fields: [
    { name: 'userId', type: idType },
    {
      name: 'revoked',
      type: listType(
        structType([
          { name: 'kind', type: keyKindType },
          { name: 'fingerprint', type: bytes32Type },
        ]),
        2,
      ),
    },
    { name: 'createdAt', type: u64Type },
  ],
}

export const keySwitchSchema: Schema = {
  purpose: 'shizuku86/key-switch/v1',
  fields: [
    { name: 'userId', type: idType },
    { name: 'oldSigningFingerprint', type: bytes32Type },
    { name: 'newKeyVersion', type: u64Type },
    { name: 'newSigningFingerprint', type: bytes32Type },
    { name: 'newReceivingFingerprint', type: bytes32Type },
    { name: 'createdAt', type: u64Type },
  ],
}

export const bundlePlainSchema: Schema = {
  purpose: 'shizuku86/bundle-plain/v1',
  fields: [
    { name: 'userId', type: idType },
    { name: 'keyVersion', type: u64Type },
    { name: 'signingSeed', type: bytes32Type },
    { name: 'receivingSecretKey', type: bytes32Type },
    { name: 'vaultKey', type: bytes32Type },
  ],
}

export const bundleSchema: Schema = {
  purpose: 'shizuku86/bundle/v1',
  fields: [
    { name: 'userId', type: idType },
    { name: 'keyVersion', type: u64Type },
    { name: 'kind', type: enumType(Object.values(BundleKind)) },
    { name: 'kdf', type: enumType(Object.values(KdfAlgorithm)) },
    { name: 'opslimit', type: u64Type },
    { name: 'memlimit', type: u64Type },
    { name: 'salt', type: bytesType(16) },
  ],
}

export const vaultSchema: Schema = {
  purpose: 'shizuku86/vault/v1',
  fields: [
    { name: 'userId', type: idType },
    { name: 'keyVersion', type: u64Type },
    { name: 'vaultVersion', type: u64Type },
  ],
}

export const exportSchema: Schema = {
  purpose: 'shizuku86/export/v1',
  fields: [
    { name: 'userId', type: idType },
    { name: 'createdAt', type: u64Type },
    { name: 'opslimit', type: u64Type },
    { name: 'memlimit', type: u64Type },
    { name: 'salt', type: bytesType(16) },
  ],
}
