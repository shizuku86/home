import { accountId, checkPublicKeys } from '../account'
import type { WirePublicKey } from '../account'
import type { StoreContext } from './store-context'
import { StoreError } from './store-error'
import type { StoreVault } from './wire'

/**
 * Keeps `personId`'s public keys as they are first seen (4.0: trust on
 * first use), after checking their self-signed certificate. A key that
 * differs from the kept one is refused (4.3): nothing is shared with, or
 * read from, that person until the keys are sorted out.
 */
export async function pinContact(
  ctx: StoreContext,
  personId: string,
  name: string,
  key: WirePublicKey,
) {
  const { sodium } = ctx
  if (personId === ctx.authUserId)
    throw new StoreError('that is this user', 400)
  checkPublicKeys(sodium, accountId(sodium, personId), key)
  const kept = ctx.vault().contacts?.[personId]
  if (kept) {
    if (
      kept.signingPublicKey !== key.signingPublicKey ||
      kept.receivingPublicKey !== key.receivingPublicKey
    )
      throw new StoreError('this person’s keys changed', 409)
    return
  }
  await ctx.deps.updateVault((current) => {
    const v = current as StoreVault
    if (v.contacts?.[personId]) return undefined
    v.contacts = {
      ...v.contacts,
      [personId]: {
        name,
        keyVersion: key.keyVersion,
        signingPublicKey: key.signingPublicKey,
        receivingPublicKey: key.receivingPublicKey,
      },
    }
    return v
  })
  const now = ctx.vault().contacts?.[personId]
  if (now?.signingPublicKey !== key.signingPublicKey)
    throw new StoreError('this person’s keys changed', 409)
}
