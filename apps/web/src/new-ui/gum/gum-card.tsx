import { TimerCard } from '../timer/timer-card'
import { GumTimer } from './gum-timer'
import { useGum } from './use-gum'

import { textOf } from '#/lib/text/text'
import gumText from '#/text/gum.gen'

const say = textOf(gumText)

/** ガム under the clock of the home's right column. */
export function GumCard() {
  const gum = useGum()
  return (
    <TimerCard
      title={say('title')}
      today={gum.state && say('today', { count: gum.state.count })}
    >
      <GumTimer gum={gum} />
    </TimerCard>
  )
}
