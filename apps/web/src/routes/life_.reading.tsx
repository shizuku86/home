import { createFileRoute } from '@tanstack/react-router'

import { sleepRoute } from '#/lib/sleep/sleep-route'
import { NewSpaceGate } from '#/new-ui/keys/new-space-gate'
import { ReadingPage } from '#/new-ui/reading/reading-parts'
import { NewFrame } from '#/new-ui/new-frame'

import { textOf } from '#/lib/text/text'
import readingText from '#/text/reading.gen'

const say = textOf(readingText)

export const Route = createFileRoute('/life_/reading')({
  head: () => ({ meta: [{ title: say('title') }] }),
  component: NewReading,
})

/** 読書, opened from 生活's right column (試作, docs/new-ui.md). */
function NewReading() {
  return (
    <NewFrame back="/life" title={say('title')}>
      <NewSpaceGate
        route={sleepRoute}
        name={say('title')}
        opening={say('opening')}
      >
        <ReadingPage />
      </NewSpaceGate>
    </NewFrame>
  )
}
