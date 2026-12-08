import { toBase64 } from '../account'
import {
  encodeAudienceStatement,
  signAudienceStatement,
} from '../audience-statement'
import type { AudienceStatement } from '../audience-statement'
import { fingerprint } from '../keys'
import { KeyKind } from '../schemas'
import type { StoreContext } from './store-context'
import type { Audience } from './store-types'

// The statements this user signs for the audiences they own (3章).

/** The first statement of a new audience: one epoch, `members` as given. */
export function firstStatement(
  ctx: StoreContext,
  audienceId: Uint8Array,
  members: AudienceStatement['members'],
): AudienceStatement {
  return {
    audienceId,
    ownerId: ctx.me,
    ownerSigningFingerprint: fingerprint(
      ctx.sodium,
      KeyKind.signing,
      ctx.own.signingPublicKey,
    ),
    version: 1n,
    writeEpoch: 1n,
    readableEpochs: [1n],
    members,
  }
}

/** A statement as the API takes it, signed by this user. */
export function wireStatement(ctx: StoreContext, statement: AudienceStatement) {
  const { sodium, own } = ctx
  return {
    version: statement.version.toString(),
    writeEpoch: statement.writeEpoch.toString(),
    readableEpochs: statement.readableEpochs.map(String),
    statement: toBase64(sodium, encodeAudienceStatement(statement)),
    signature: toBase64(
      sodium,
      signAudienceStatement(
        sodium,
        statement,
        own.signingPublicKey,
        own.signingSecretKey,
      ),
    ),
  }
}

/**
 * Replaces an owned audience's statement with the next version listing
 * `members`; StoreConflict when the stored one is no longer `target`'s.
 */
export async function replaceMembers(
  ctx: StoreContext,
  target: Audience,
  members: AudienceStatement['members'],
): Promise<AudienceStatement> {
  const statement: AudienceStatement = {
    ...target.statement,
    version: target.statement.version + 1n,
    members,
  }
  await ctx.call(`/audiences/${target.id}`, {
    method: 'PUT',
    body: {
      expectedVersion: target.statement.version.toString(),
      ...wireStatement(ctx, statement),
    },
  })
  ctx.deps.checkpoints.raise(
    ctx.checkpointKey('audience', target.id),
    statement.version,
  )
  return statement
}
