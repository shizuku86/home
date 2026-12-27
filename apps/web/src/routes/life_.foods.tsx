import { createFileRoute } from '@tanstack/react-router'

import { foodRoute } from '#/lib/food'
import { NewSpaceGate } from '#/new-ui/keys/new-space-gate'
import { FoodItemsPage } from '#/new-ui/life/records/food-items-page'
import { NewFrame } from '#/new-ui/new-frame'

import { textOf } from '#/lib/text/text'
import newLifeRecordsText from '#/text/new-life-records.gen'

const say = textOf(newLifeRecordsText)

export const Route = createFileRoute('/life_/foods')({
  head: () => ({ meta: [{ title: say('foods.title') }] }),
  component: NewFoods,
})

/** いつもの食べ物・飲み物, opened from 食事 and from a meal's window (docs/meals-api.md). */
function NewFoods() {
  return (
    <NewFrame back="/life/meals" title={say('foods.title')}>
      <NewSpaceGate
        route={foodRoute}
        name={say('foods.title')}
        opening={say('meals.opening')}
      >
        <FoodItemsPage />
      </NewSpaceGate>
    </NewFrame>
  )
}
