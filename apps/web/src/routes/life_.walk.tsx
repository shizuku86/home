import { createFileRoute } from '@tanstack/react-router'

import { sleepRoute } from '#/lib/sleep/sleep-route'
import { NewSpaceGate } from '#/new-ui/keys/new-space-gate'
import { WalkPage } from '#/new-ui/walk/walk-parts'
import { NewFrame } from '#/new-ui/new-frame'

import { textOf } from '#/lib/text/text'
import walkText from '#/text/walk.gen'

const say = textOf(walkText)

export const Route = createFileRoute('/life_/walk')({
  head: () => ({ meta: [{ title: say('title') }] }),
  component: NewWalk,
})

/** 散歩, opened from 生活's right column (試作, docs/new-ui.md). */
function NewWalk() {
  return (
    <NewFrame back="/life" title={say('title')}>
      <NewSpaceGate
        route={sleepRoute}
        name={say('title')}
        opening={say('opening')}
      >
        <WalkPage />
      </NewSpaceGate>
    </NewFrame>
  )
}
