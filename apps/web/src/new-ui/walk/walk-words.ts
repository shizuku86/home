import type { Walk } from '#/lib/walk/walk-types'
import { isOut } from '#/lib/walk/walks'
import { timeValue } from '#/lib/sleep/moment-input'

import { textOf } from '#/lib/text/text'
import walkText from '#/text/walk.gen'

const say = textOf(walkText)

/** 45分, 1時間5分. */
export const lengthText = (minutes: number) =>
  minutes < 60
    ? say('minutes', { minutes })
    : say('hours', { hours: Math.floor(minutes / 60), minutes: minutes % 60 })

/** 09:10〜09:55; without its end, that it is not back, or never said. */
export function whenText(walk: Walk, now: number) {
  const from = timeValue(new Date(walk.startedAt))
  if (walk.endedAt !== null)
    return say('from-to', { from, to: timeValue(new Date(walk.endedAt)) })
  return isOut(walk, now)
    ? say('from-out', { from })
    : say('from-only', { from })
}
