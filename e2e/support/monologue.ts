import { loadSodium } from '../../packages/e2ee/src/index'
import { photoCipher } from '../../apps/web/src/lib/photos/photo-cipher'
import { createSealedMonologue } from '../../apps/web/src/lib/monologue/sealed-monologue'
import type { Owner } from './owner'

/**
 * The owner's encrypted ひとりごと posts, opened in the test with their
 * keys: to put posts in before the page opens, and to read what it saved.
 * Photos are left to the page.
 */
export async function monologueOf(owner: Owner) {
  const audienceId = await owner.space('monologue')
  const unused = () => {
    throw new Error('photos are added on the page')
  }
  return createSealedMonologue({
    store: owner.store,
    audienceId,
    cipher: photoCipher(await loadSodium()),
    blobs: { put: unused, get: unused, remove: unused },
  })
}
