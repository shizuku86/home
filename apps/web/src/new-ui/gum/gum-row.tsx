import { Timer } from 'lucide-react'

import type { ChewedGum } from '#/lib/gum/gum'
import { Row, clock } from '../life/life-row'
import { GumTimer } from './gum-timer'
import { useGum } from './use-gum'

import { textOf } from '#/lib/text/text'
import gumText from '#/text/gum.gen'

const say = textOf(gumText)

function lineOf(gum: ChewedGum, chewing: boolean) {
  const from = clock(new Date(gum.since).toISOString())
  if (chewing) return say('one-now', { clock: from })
  return gum.minutes === undefined
    ? say('one-unknown', { clock: from })
    : say('one', { clock: from, minutes: gum.minutes })
}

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
            <li key={one.id}>{lineOf(one, one.id === state.chewing?.id)}</li>
          ))}
        </ul>
      )}
    </Row>
  )
}
