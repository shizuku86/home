import { accountId, fromBase64, toBase64 } from '../account'
import { grantAudienceKey } from '../envelope'
import { fingerprint } from '../keys'
import { KeyKind } from '../schemas'
import { equalBytes } from '../sodium'
import { replaceMembers } from './audience-statement'
import { ownedAudience } from './audiences'
import type { StoreContext } from './store-context'
import { StoreError } from './store-error'

/**
 * Adds a verified contact to an audience this user owns (4.6 event 1):
 * the new statement lists them with their pinned keys, then they receive
 * the key of every readable epoch. They can read everything already in
 * the audience.
 */
export async function addMember(
  ctx: StoreContext,
  audienceId: string,
  contactAuthUserId: string,
) {
  const { sodium, own } = ctx
  const target = await ownedAudience(
    ctx,
    audienceId,
    'only the owner adds members',
  )
  const contact = ctx.vault().contacts?.[contactAuthUserId]
  if (!contact) throw new StoreError('pin this person first', 400)
  const memberId = accountId(sodium, contactAuthUserId)
  const signingPublicKey = fromBase64(sodium, contact.signingPublicKey, 32)
  const receivingPublicKey = fromBase64(sodium, contact.receivingPublicKey, 32)
  const member = {
    userId: memberId,
    signingFingerprint: fingerprint(sodium, KeyKind.signing, signingPublicKey),
    receivingFingerprint: fingerprint(
      sodium,
      KeyKind.receiving,
      receivingPublicKey,
    ),
  }
  // Already listed with these keys (a grant is being sent again): the
  // signed statement stays as it is.
  const listed = target.statement.members.some(
    (m) =>
      equalBytes(m.userId, memberId) &&
      equalBytes(m.signingFingerprint, member.signingFingerprint) &&
      equalBytes(m.receivingFingerprint, member.receivingFingerprint),
  )
  const statement = listed
    ? target.statement
    : await replaceMembers(ctx, target, [
        ...target.statement.members.filter(
          (m) => !equalBytes(m.userId, memberId),
        ),
        member,
      ])
  for (const epoch of statement.readableEpochs) {
    const key = target.keys.get(epoch)
    if (!key) throw new StoreError('the audience key is missing')
    const grant = grantAudienceKey(
      sodium,
      {
        audienceId: statement.audienceId,
        ownerId: ctx.me,
        ownerSigningPublicKey: own.signingPublicKey,
        epoch,
        recipientId: memberId,
        recipientReceivingPublicKey: receivingPublicKey,
      },
      key,
      own.signingSecretKey,
    )
    await ctx.call(
      `/audiences/${audienceId}/grants/${epoch}/${encodeURIComponent(contactAuthUserId)}`,
      {
        method: 'PUT',
        body: {
          wrappedKey: toBase64(sodium, grant.wrapped),
          signature: toBase64(sodium, grant.signature),
        },
      },
    )
  }
}
