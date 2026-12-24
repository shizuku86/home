import { createFileRoute } from '@tanstack/react-router'

import { QuotesPage } from '#/new-ui/quotes/quotes-page'

import { textOf } from '#/lib/text/text'
import quotesText from '#/text/quotes.gen'

const say = textOf(quotesText)

/** 名言集 in the new UI (docs/new-ui.md). */
export const Route = createFileRoute('/new_/quotes')({
  head: () => ({ meta: [{ title: say('title') }] }),
  component: QuotesPage,
})
