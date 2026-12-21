import { SpaceRoute } from './sealed-space/space-route'
import type { SealedItems } from './sealed-items'

import { textOf } from './text/text'
import appText from '../text/app.gen'

const say = textOf(appText)
// The items (日用品・食品), encrypted and kept in this tab: opened by the
// SealedItemsProvider, and reached by the items page through here.

export const itemsRoute = new SpaceRoute<SealedItems>({
  get locked() {
    return say('items-route.locked')
  },
  get notOpened() {
    return say('food.not-opened')
  },
})
