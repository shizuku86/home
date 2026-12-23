import { createFileRoute } from '@tanstack/react-router'

import { itemsRoute } from '#/lib/items-route'
import { ItemsPage } from '#/new-ui/items/items-page'
import { NewSpaceGate } from '#/new-ui/keys/new-space-gate'
import { NewFrame } from '#/new-ui/new-frame'

import { textOf } from '#/lib/text/text'
import newItemsText from '#/text/new-items.gen'

const say = textOf(newItemsText)

export const Route = createFileRoute('/new_/items')({
  head: () => ({ meta: [{ title: say('title') }] }),
  component: NewItems,
})

/** The new 日用品 (試作, docs/new-ui.md), under 蔵書 in the menu. */
function NewItems() {
  return (
    <NewFrame title={say('title')}>
      <NewSpaceGate
        route={itemsRoute}
        name={say('title')}
        opening={say('opening')}
        current="/items"
      >
        <ItemsPage />
      </NewSpaceGate>
    </NewFrame>
  )
}
