import { createFileRoute } from '@tanstack/react-router'

import { foodRoute } from '#/lib/food'
import { NewSpaceGate } from '#/new-ui/keys/new-space-gate'
import { MealsPage } from '#/new-ui/life/records/meals-page'
import { NewFrame } from '#/new-ui/new-frame'

import { textOf } from '#/lib/text/text'
import newLifeRecordsText from '#/text/new-life-records.gen'

const say = textOf(newLifeRecordsText)

export const Route = createFileRoute('/new_/life_/meals')({
  head: () => ({ meta: [{ title: say('meals.title') }] }),
  component: NewMeals,
})

/** 食事, opened from 生活's right column (試作, docs/new-ui.md). */
function NewMeals() {
  return (
    <NewFrame back="/new/life" title={say('meals.title')}>
      <NewSpaceGate
        route={foodRoute}
        name={say('meals.title')}
        opening={say('meals.opening')}
        current="/meals"
      >
        <MealsPage />
      </NewSpaceGate>
    </NewFrame>
  )
}
