import { wordsOf } from '../span/span-words'
import { spanSource, useSpans } from '../span/use-spans'

import walkText from '#/text/walk.gen'

const walks = spanSource((engine) => engine.walks, wordsOf(walkText))

/** 散歩. */
export const useWalks = () => useSpans(walks)
