import { Timer } from 'lucide-react'

import { chewedSeconds } from '#/lib/gum/gum'
import { Row } from '../life/life-row'
import { gumLine } from './gum-line'
import { GumTimer } from './gum-timer'
import { useGum } from './use-gum'

import { textOf } from '#/lib/text/text'
import gumText from '#/text/gum.gen'

const say = textOf(gumText)

/** ガム on 生活: the timer, and how long each of the day was chewed. */
export function GumRow() {
  const gum = useGum()
  const { state } = gum
  return (
    <Row
      label={say('title')}
      doneAt={undefined}
      state={state ? say('today', { count: state.count }) : ''}
      mark={<Timer aria-hidden="true" className="size-5" />}
    >
      <GumTimer gum={gum} />
      {state && state.today.length > 0 && (
        <ul
          aria-label={say('list')}
          className="mt-3 grid gap-1 text-n-sm text-n-muted tabular-nums"
        >
          {state.today.map((one) => (
            <li key={one.since}>
              {gumLine(one, one === state.chewing, chewedSeconds([one]))}
            </li>
          ))}
        </ul>
      )}
    </Row>
  )
}
