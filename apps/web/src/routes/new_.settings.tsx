import { createFileRoute } from '@tanstack/react-router'

import { NewComingPage } from '#/new-ui/new-coming-page'

import { textOf } from '#/lib/text/text'
import newHomeText from '#/text/new-home.gen'

const say = textOf(newHomeText)

export const Route = createFileRoute('/new_/settings')({
  head: () => ({ meta: [{ title: say('menu.settings') }] }),
  component: () => (
    <NewComingPage
      title={say('menu.settings')}
      coming={say('coming.settings')}
    />
  ),
})
