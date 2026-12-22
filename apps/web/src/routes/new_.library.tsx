import { createFileRoute } from '@tanstack/react-router'

import { NewLibraryAside } from '#/new-ui/library/new-library-aside'
import { NewComingPage } from '#/new-ui/new-coming-page'

import { textOf } from '#/lib/text/text'
import newHomeText from '#/text/new-home.gen'

const say = textOf(newHomeText)

export const Route = createFileRoute('/new_/library')({
  head: () => ({ meta: [{ title: say('menu.library') }] }),
  component: () => (
    <NewComingPage
      title={say('menu.library')}
      coming={say('coming.library')}
      aside={<NewLibraryAside />}
    />
  ),
})
