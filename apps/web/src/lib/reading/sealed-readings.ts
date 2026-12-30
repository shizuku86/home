import { createSealedSpans } from '../span/sealed-spans'
import { READING_KIND } from '../span/span-types'
import type { SpanStore } from '../span/span-types'

import { textOf } from '#/lib/text/text'
import readingText from '#/text/reading.gen'

const say = textOf(readingText)

/** 読書, each with the devices' hold made for it (docs/reading.md). */
export const createSealedReadings = (deps: {
  store: SpanStore
  audienceId: string
  now?: () => number
  newId?: () => string
}) => createSealedSpans({ ...deps, kind: READING_KIND, say })
