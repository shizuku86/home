import { totalMinutes } from '#/lib/walk/walks'
import { TimerCard } from '../timer/timer-card'
import { useWalks } from './use-walks'
import { WalkTimer } from './walk-timer'
import { lengthText } from './walk-words'

import { textOf } from '#/lib/text/text'
import walkText from '#/text/walk.gen'

const say = textOf(walkText)

/** 散歩 in the home's right column, under ガム. */
export function WalkCard() {
  const walks = useWalks()
  return (
    <TimerCard
      title={say('title')}
      today={
        walks.records &&
        say('today', { time: lengthText(totalMinutes(walks.records.today)) })
      }
    >
      <WalkTimer walks={walks} />
    </TimerCard>
  )
}
