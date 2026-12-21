import { textOf } from '#/lib/text/text'
import itemsText from '#/text/items.gen'

const say = textOf(itemsText)

/** An item's status, as the page names it. */
export const statuses = {
  get active() {
    return say('item-statuses.active')
  },
  get consumed() {
    return say('item-statuses.consumed')
  },
  get discarded() {
    return say('item-statuses.discarded')
  },
} as const
