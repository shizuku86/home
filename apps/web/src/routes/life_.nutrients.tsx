import { createFileRoute } from '@tanstack/react-router'

import { foodRoute } from '#/lib/food'
import { NewSpaceGate } from '#/new-ui/keys/new-space-gate'
import { NutritionPage } from '#/new-ui/life/records/nutrition-page'
import { NewFrame } from '#/new-ui/new-frame'

import { textOf } from '#/lib/text/text'
import newLifeRecordsText from '#/text/new-life-records.gen'

const say = textOf(newLifeRecordsText)

export const Route = createFileRoute('/life_/nutrients')({
  head: () => ({ meta: [{ title: say('nutrition.title') }] }),
  component: NewNutrition,
})

/** 栄養素, a day's in all and over days, opened from 食事 (docs/meals-api.md). */
function NewNutrition() {
  return (
    <NewFrame back="/life/meals" title={say('nutrition.title')}>
      <NewSpaceGate
        route={foodRoute}
        name={say('nutrition.title')}
        opening={say('meals.opening')}
      >
        <NutritionPage />
      </NewSpaceGate>
    </NewFrame>
  )
}
