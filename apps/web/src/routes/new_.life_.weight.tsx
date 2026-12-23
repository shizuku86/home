import { createFileRoute } from '@tanstack/react-router'

import { sleepRoute } from '#/lib/sleep/sleep-route'
import { NewSpaceGate } from '#/new-ui/keys/new-space-gate'
import { WeightPage } from '#/new-ui/life/records/weight-page'
import { NewFrame } from '#/new-ui/new-frame'

import { textOf } from '#/lib/text/text'
import newLifeRecordsText from '#/text/new-life-records.gen'

const say = textOf(newLifeRecordsText)

export const Route = createFileRoute('/new_/life_/weight')({
  head: () => ({ meta: [{ title: say('weight.title') }] }),
  component: NewWeight,
})

/** 体重, opened from 生活's right column (試作, docs/new-ui.md). */
function NewWeight() {
  return (
    <NewFrame back="/new/life" title={say('weight.title')}>
      <NewSpaceGate
        route={sleepRoute}
        name={say('weight.title')}
        opening={say('weight.opening')}
        current="/routine"
      >
        <WeightPage />
      </NewSpaceGate>
    </NewFrame>
  )
}
