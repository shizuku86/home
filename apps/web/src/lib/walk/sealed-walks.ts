import { createSealedSpans } from '../span/sealed-spans'
import { WALK_KIND } from '../span/span-types'
import type { SpanStore } from '../span/span-types'

import { textOf } from '#/lib/text/text'
import walkText from '#/text/walk.gen'

const say = textOf(walkText)

/** 散歩, each set out on and come back from. */
export const createSealedWalks = (deps: {
  store: SpanStore
  audienceId: string
  now?: () => number
  newId?: () => string
}) => createSealedSpans({ ...deps, kind: WALK_KIND, say })
