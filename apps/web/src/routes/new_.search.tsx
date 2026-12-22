import { createFileRoute } from '@tanstack/react-router'

import { NewComingPage } from '#/new-ui/new-coming-page'

import { textOf } from '#/lib/text/text'
import newHomeText from '#/text/new-home.gen'

const say = textOf(newHomeText)

export const Route = createFileRoute('/new_/search')({
  head: () => ({ meta: [{ title: say('menu.search') }] }),
  component: () => (
    <NewComingPage title={say('menu.search')} coming={say('coming.search')} />
  ),
})
