import { parseSleepShare } from '../shared-sleep'
import type { SharedSleep } from '../shared-sleep'
import type { ShelfReader } from './read-shelves'
import { SLEEP, liveItem } from './shelf-items'

/**
 * `ownerId`'s sleep records, if they accepted this user and made them
 * public; undefined otherwise.
 */
export async function readSleep(
  store: ShelfReader,
  ownerId: string,
): Promise<SharedSleep | undefined> {
  const audience = (await store.listAudiences()).find(
    (a) => !a.owned && a.ownerId === ownerId,
  )
  if (!audience) return undefined
  const content = await store.readAudience(audience.id, audience)
  const item = liveItem(content.items, SLEEP)
  return item && parseSleepShare(item.json)
}
