import { uuidString } from '../canonical'
import { accountId, fromBase64 } from '../account'
import {
  decodeAudienceStatement,
  verifyAudienceStatement,
} from '../audience-statement'
import type { AudienceStatement } from '../audience-statement'
import { acceptAudienceKey } from '../envelope'
import { CryptoFormatError, equalBytes } from '../sodium'
import type { StoreContext } from './store-context'
import type { Audience } from './store-types'
import type { WireAudience } from './wire'

/**
 * Verifies an audience as served; undefined when its owner is not trusted.
 * The owner's signed statement is checked against the owner's pinned key
 * and the last version this device saw, and the plain columns the server
 * uses must say what the owner signed.
 */
export function verifyAudience(
  ctx: StoreContext,
  wire: WireAudience,
): Audience | undefined {
  const { sodium, deps } = ctx
  const ownerKey = ctx.trustedOwnerKey(wire.ownerId)
  if (!ownerKey) return undefined
  const statement = decodeAudienceStatement(fromBase64(sodium, wire.statement))
  const checkpoint = ctx.checkpointKey('audience', wire.id)
  const minVersion = deps.checkpoints.get(checkpoint)
  const signature = fromBase64(sodium, wire.signature, 64)
  verifyAudienceStatement(sodium, statement, signature, ownerKey, minVersion)
  if (
    uuidString(statement.audienceId) !== wire.id ||
    !equalBytes(statement.ownerId, accountId(sodium, wire.ownerId)) ||
    statement.version !== BigInt(wire.version) ||
    statement.writeEpoch !== BigInt(wire.writeEpoch) ||
    [...statement.readableEpochs].sort().join(',') !==
      wire.readableEpochs.map(BigInt).sort().join(',')
  )
    throw new CryptoFormatError('audience row does not match its statement')
  deps.checkpoints.raise(checkpoint, statement.version)
  const owned = wire.ownerId === ctx.authUserId
  return {
    id: wire.id,
    ownerId: wire.ownerId,
    ownerName: wire.ownerName,
    owned,
    statement,
    keys: owned
      ? ownedKeys(ctx, wire.id)
      : grantedKeys(ctx, wire, statement, {
          ownerKey,
          signature,
          minVersion,
        }),
  }
}

/** An owned audience's keys, as the vault keeps them. */
function ownedKeys(ctx: StoreContext, audienceId: string) {
  const keys = new Map<bigint, Uint8Array>()
  for (const [epoch, key] of Object.entries(
    ctx.vault().audiences?.[audienceId]?.keys ?? {},
  ))
    keys.set(BigInt(epoch), fromBase64(ctx.sodium, key, 32))
  return keys
}

/** The keys the owner granted this user, for the readable epochs. */
function grantedKeys(
  ctx: StoreContext,
  wire: WireAudience,
  statement: AudienceStatement,
  checked: { ownerKey: Uint8Array; signature: Uint8Array; minVersion: bigint },
) {
  const { sodium, own } = ctx
  const keys = new Map<bigint, Uint8Array>()
  for (const grant of wire.grants) {
    const epoch = BigInt(grant.epoch)
    if (!statement.readableEpochs.includes(epoch)) continue
    keys.set(
      epoch,
      acceptAudienceKey(
        sodium,
        {
          audienceId: statement.audienceId,
          ownerId: statement.ownerId,
          ownerSigningPublicKey: checked.ownerKey,
          epoch,
          recipientId: ctx.me,
          recipientReceivingPublicKey: own.receivingPublicKey,
        },
        {
          wrapped: fromBase64(sodium, grant.wrappedKey),
          signature: fromBase64(sodium, grant.signature, 64),
        },
        own.receivingSecretKey,
        {
          statement,
          signature: checked.signature,
          minVersion: checked.minVersion,
        },
      ),
    )
  }
  return keys
}
