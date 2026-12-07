import { SealedEntries } from '../sealed-records/sealed-entries'
import type { SealedChange, SealedPlan } from '../sealed-records/sealed-entries'
import { ITEM_KIND } from './item-types'
import type {
  ItemStatus,
  ItemsResponse,
  ItemsStore,
  StoredItem,
} from './item-types'
import { ItemsTampered } from './items-tampered'
import { parseStoredItem } from './parse-stored-item'

export type ItemPlan = SealedPlan<StoredItem, typeof ITEM_KIND, ItemsResponse>

/** The items of one audience. */
export class ItemEntries extends SealedEntries<StoredItem, typeof ITEM_KIND> {
  constructor(store: ItemsStore, audienceId: string) {
    super(store, audienceId, {
      kinds: [ITEM_KIND],
      parse: (json) => parseStoredItem(json),
      tampered: () =>
        new ItemsTampered('the stored items do not match their signed index'),
    })
  }

  /**
   * As the API: the items of a status (or all), only those due at `at`
   * when asked; soonest reminder first, none last, then by ID.
   */
  listed(status: ItemStatus | null, due: boolean, at: number) {
    return this.live()
      .filter(([, { value }]) => status === null || value.status === status)
      .filter(
        ([, { value }]) =>
          !due ||
          (value.status === 'active' &&
            value.remindAt !== null &&
            value.remindAt <= at &&
            value.notifiedAt === null),
      )
      .sort(([aId, a], [bId, b]) => {
        const ra = a.value.remindAt,
          rb = b.value.remindAt
        if ((ra === null) !== (rb === null)) return ra === null ? 1 : -1
        if (ra !== null && rb !== null && ra !== rb) return ra - rb
        return aId < bId ? -1 : aId > bId ? 1 : 0
      })
  }
}

/** An item written over the version read (deleted without `item`). */
export const writeItem = (
  id: string,
  expectedVersion: bigint,
  item?: StoredItem,
): SealedChange<StoredItem, typeof ITEM_KIND> => ({
  id,
  kind: ITEM_KIND,
  expectedVersion,
  value: item,
})
