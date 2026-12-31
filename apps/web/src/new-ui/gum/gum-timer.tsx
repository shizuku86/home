import { gumClock } from '#/lib/gum/gum'
import { LapTimer } from '../timer/lap-timer'
import type { useGum } from './use-gum'

import { textOf } from '#/lib/text/text'
import gumText from '#/text/gum.gen'

const say = textOf(gumText)

/** How long the gum has been chewed, beside ガムを噛む and 噛み終わった. */
export function GumTimer({ gum }: { gum: ReturnType<typeof useGum> }) {
  const chewing = gum.state?.chewing
  return (
    <LapTimer
      label={say('time')}
      clock={chewing && gumClock(chewing.since, gum.now)}
      locked={gum.status === 'locked'}
      begin={{
        label: say('chew'),
        enabled: gum.canChew,
        onPress: () => void gum.chew(),
      }}
      end={{
        label: say('end'),
        enabled: gum.canEnd,
        onPress: () => void gum.end(),
      }}
      error={gum.error}
    />
  )
}
