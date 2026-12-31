import type { Span } from '#/lib/span/span-types'
import { isOpen } from '#/lib/span/spans'
import { timeValue } from '#/lib/sleep/moment-input'

import { textOf } from '#/lib/text/text'
import type walkText from '#/text/walk.gen'

type Key = keyof (typeof walkText)['ja']

/** The words of one kind of span: each has the texts the walks have. */
export type SpanWords = (
  key: Key,
  values?: Record<string, string | number>,
) => string

export const wordsOf = (area: { ja: Readonly<Record<Key, string>> }) =>
  textOf<typeof area>(area)

/** 45分, 1時間5分. */
export const lengthText = (say: SpanWords, minutes: number) =>
  minutes < 60
    ? say('minutes', { minutes })
    : say('hours', { hours: Math.floor(minutes / 60), minutes: minutes % 60 })

/** 09:10〜09:55; without its end, that it goes on, or was never said. */
export function whenText(say: SpanWords, span: Span, now: number) {
  const from = timeValue(new Date(span.startedAt))
  if (span.endedAt !== null)
    return say('from-to', { from, to: timeValue(new Date(span.endedAt)) })
  return isOpen(span, now)
    ? say('from-out', { from })
    : say('from-only', { from })
}
