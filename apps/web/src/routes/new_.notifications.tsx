import { createFileRoute } from '@tanstack/react-router'

import { NewComingPage } from '#/new-ui/new-coming-page'

import { textOf } from '#/lib/text/text'
import newHomeText from '#/text/new-home.gen'

const say = textOf(newHomeText)

export const Route = createFileRoute('/new_/notifications')({
  head: () => ({ meta: [{ title: say('menu.notifications') }] }),
  component: () => (
    <NewComingPage
      title={say('menu.notifications')}
      coming={say('coming.notifications')}
    />
  ),
})
