import { accountId } from '../account'
import { equalBytes } from '../sodium'
import { replaceMembers } from './audience-statement'
import { ownedAudience } from './audiences'
import type { StoreContext } from './store-context'

/**
 * Drops a member from the signed statement. The server has already
 * taken back their grants when the follow ended (4.9); the audience key
 * is not replaced (4.6 event 2 is not done here, see 4.9).
 */
export async function removeMember(
  ctx: StoreContext,
  audienceId: string,
  personId: string,
) {
  const target = await ownedAudience(
    ctx,
    audienceId,
    'only the owner removes members',
  )
  const memberId = accountId(ctx.sodium, personId)
  const others = target.statement.members.filter(
    (m) => !equalBytes(m.userId, memberId),
  )
  if (others.length === target.statement.members.length) return
  await replaceMembers(ctx, target, others)
}
