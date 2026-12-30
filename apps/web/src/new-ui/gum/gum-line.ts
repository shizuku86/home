import type { ChewedGum } from '#/lib/gum/gum'
import { clock } from '../life/life-row'

import { textOf } from '#/lib/text/text'
import gumText from '#/text/gum.gen'

const say = textOf(gumText)

const clockOf = (at: number) => clock(new Date(at).toISOString())

/** 20分15秒. */
export const lengthText = (seconds: number) =>
  say('length', { minutes: Math.floor(seconds / 60), seconds: seconds % 60 })

/** One piece: when it was chewed, and for how long. */
export function gumLine(piece: ChewedGum, chewing: boolean, seconds: number) {
  const from = clockOf(piece.since)
  if (chewing) return say('one-now', { from })
  return piece.until === undefined
    ? say('one-unknown', { from })
    : say('one', {
        from,
        to: clockOf(piece.until),
        length: lengthText(seconds),
      })
}
