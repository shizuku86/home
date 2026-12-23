import { createFileRoute } from '@tanstack/react-router'

import { sleepRoute } from '#/lib/sleep/sleep-route'
import { NewSpaceGate } from '#/new-ui/keys/new-space-gate'
import { SleepPage } from '#/new-ui/life/records/sleep-page'
import { NewFrame } from '#/new-ui/new-frame'

import { textOf } from '#/lib/text/text'
import newLifeRecordsText from '#/text/new-life-records.gen'

const say = textOf(newLifeRecordsText)

export const Route = createFileRoute('/new_/life_/sleep')({
  head: () => ({ meta: [{ title: say('sleep.title') }] }),
  component: NewSleep,
})

/** 睡眠, opened from 生活's right column (試作, docs/new-ui.md). */
function NewSleep() {
  return (
    <NewFrame back="/new/life" title={say('sleep.title')}>
      <NewSpaceGate
        route={sleepRoute}
        name={say('sleep.title')}
        opening={say('sleep.opening')}
        current="/routine"
      >
        <SleepPage />
      </NewSpaceGate>
    </NewFrame>
  )
}
