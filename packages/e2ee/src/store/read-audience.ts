import { uuidString } from '../canonical'
import { checkAgainstIndex } from '../item-index'
import { openItem } from '../items'
import { trustedAudience } from './audiences'
import { readEpoch } from './read-epoch'
import type { StoreContext } from './store-context'
import type { Audience, AudienceContent } from './store-types'
import type { WireContent } from './wire'

/**
 * The items of an audience, checked against the owner's signed index.
 * `verified`, an audience `listAudiences` just gave, saves fetching and
 * checking the list again.
 */
export async function readAudience(
  ctx: StoreContext,
  audienceId: string,
  verified?: Audience,
): Promise<AudienceContent> {
  const { sodium } = ctx
  const target =
    verified?.id === audienceId
      ? verified
      : await trustedAudience(ctx, audienceId)
  const content = await ctx.call<WireContent>(
    `/audiences/${audienceId}/content`,
  )
  const result: AudienceContent = {
    items: [],
    problems: { missing: [], mismatched: [], unlisted: [] },
  }
  for (const epoch of target.statement.readableEpochs) {
    const read = readEpoch(ctx, target, epoch, content)
    if (!read) continue
    if (!result.latestIndex || BigInt(result.latestIndex.epoch) < epoch)
      result.latestIndex = {
        epoch: String(epoch),
        version: String(read.indexVersion),
      }
    const problems = checkAgainstIndex(sodium, read.entries, read.rows)
    const bad = new Set(
      [...problems.mismatched, ...problems.unlisted].map(uuidString),
    )
    result.problems.missing.push(...problems.missing.map(uuidString))
    result.problems.mismatched.push(...problems.mismatched.map(uuidString))
    result.problems.unlisted.push(...problems.unlisted.map(uuidString))
    for (const row of read.rows) {
      const id = uuidString(row.itemId)
      if (bad.has(id)) continue
      result.items.push({
        id,
        kind: row.kind,
        version: row.version,
        state: row.state,
        json: openItem(sodium, read.key, row),
      })
    }
  }
  return result
}
