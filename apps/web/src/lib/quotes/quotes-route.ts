import { SpaceRoute } from '../sealed-space/space-route'
import { textOf } from '../text/text'
import quotesText from '../../text/quotes.gen'
import type { SealedQuotes } from './sealed-quotes'

// The 名言集 quotes, encrypted and opened in this tab by the
// SealedQuotesProvider; the page reaches them through here.

const say = textOf(quotesText)

export const quotesRoute = new SpaceRoute<SealedQuotes>({
  locked: say('locked'),
  notOpened: say('not-opened'),
})
