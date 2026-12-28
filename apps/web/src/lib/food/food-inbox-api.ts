import { apiJson } from '#/lib/api/api-request'

import { textOf } from '../text/text'
import mealsText from '../../text/meals.gen'
import type { FoodInbox, InboxItem } from './food-inbox'

const say = textOf(mealsText)

// The inbox (food-inbox.ts) over the API: apps/api/src/inbox/inbox-app.ts.

const fallback = () => say('food-inbox.fallback')

/** The inbox over the API, opened with `open` (the store's `openSealed`). */
export function apiFoodInbox(user: string, open: FoodInbox['open']): FoodInbox {
  return {
    list: async () =>
      (
        await apiJson<{ items: InboxItem[] }>(
          // Says it takes meals: a page from before them is not given any.
          '/inbox/items?meals=1',
          {},
          {
            fallback: fallback(),
          },
        )
      ).items,
    remove: async (id) => {
      await apiJson<{ ok: true }>(
        `/inbox/items/${encodeURIComponent(id)}`,
        { method: 'DELETE', user },
        { fallback: fallback() },
      )
    },
    open,
  }
}
