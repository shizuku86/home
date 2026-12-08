import { uuidString } from '../canonical'
import { toBase64 } from '../account'
import { newAudienceKey, newId } from '../items'
import { firstStatement, wireStatement } from './audience-statement'
import type { StoreContext } from './store-context'
import type { StoreVault } from './wire'

/**
 * Creates an audience with no members. The key goes into the vault first
 * (A.5), so a failure after it never leaves data nobody can read.
 */
export async function createAudience(ctx: StoreContext): Promise<string> {
  const { sodium } = ctx
  const idBytes = newId(sodium)
  const id = uuidString(idBytes)
  const key = newAudienceKey(sodium)
  await ctx.deps.updateVault((current) => {
    const v = current as StoreVault
    v.audiences = {
      ...v.audiences,
      [id]: { keys: { '1': toBase64(sodium, key) } },
    }
    return v
  })
  await ctx.call('/audiences', {
    method: 'POST',
    body: { id, ...wireStatement(ctx, firstStatement(ctx, idBytes, [])) },
  })
  ctx.deps.checkpoints.raise(ctx.checkpointKey('audience', id), 1n)
  return id
}

/**
 * The audience the vault keeps under `field`, created on first use. When
 * another tab created one meanwhile, the one the vault kept wins.
 */
export async function keptAudience(
  ctx: StoreContext,
  field: 'privateAudience' | 'followersAudience',
): Promise<string> {
  const known = ctx.vault()[field]
  if (known) return known
  const id = await createAudience(ctx)
  await ctx.deps.updateVault((current) => {
    const v = current as StoreVault
    if (v[field]) return undefined
    v[field] = id
    return v
  })
  return ctx.vault()[field] ?? id
}
