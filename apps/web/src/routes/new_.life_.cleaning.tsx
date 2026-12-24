import { createFileRoute } from '@tanstack/react-router'

import { sleepRoute } from '#/lib/sleep/sleep-route'
import { NewSpaceGate } from '#/new-ui/keys/new-space-gate'
import { CleaningPage } from '#/new-ui/life/records/cleaning-page'
import { NewFrame } from '#/new-ui/new-frame'

import { textOf } from '#/lib/text/text'
import newLifeRecordsText from '#/text/new-life-records.gen'

const say = textOf(newLifeRecordsText)

export const Route = createFileRoute('/new_/life_/cleaning')({
  head: () => ({ meta: [{ title: say('cleaning.title') }] }),
  component: NewCleaning,
})

/** 掃除, opened from 生活's right column (試作, docs/new-ui.md). */
function NewCleaning() {
  return (
    <NewFrame back="/new/life" title={say('cleaning.title')}>
      <NewSpaceGate
        route={sleepRoute}
        name={say('cleaning.title')}
        opening={say('cleaning.opening')}
        current="/routine"
      >
        <CleaningPage />
      </NewSpaceGate>
    </NewFrame>
  )
}
