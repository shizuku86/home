import { accountId } from '../account'
import { equalBytes } from '../sodium'
import { findAudience } from './audiences'
import type { StoreContext } from './store-context'
import { StoreError } from './store-error'

/**
 * The pinned people of an owned audience: `listed` in the signed
 * statement, and `granted` when the server holds their key for every
 * readable epoch. Either can be missing after a failed or interrupted
 * write, or after the server took grants back (4.9).
 */
export async function listMembers(ctx: StoreContext, audienceId: string) {
  const { wire, audience: target } = await findAudience(ctx, audienceId)
  if (!target.owned) throw new StoreError('only the owner lists members', 403)
  const epochs = target.statement.readableEpochs.map(String)
  return Object.keys(ctx.vault().contacts ?? {})
    .map((personId) => {
      const memberId = accountId(ctx.sodium, personId)
      const held = new Set(
        wire.members.filter((m) => m.memberId === personId).map((m) => m.epoch),
      )
      return {
        id: personId,
        listed: target.statement.members.some((m) =>
          equalBytes(m.userId, memberId),
        ),
        granted: epochs.every((epoch) => held.has(epoch)),
      }
    })
    .filter((m) => m.listed || m.granted)
}
