import { createFileRoute } from '@tanstack/react-router'

import { NewFrame } from '#/new-ui/new-frame'
import { NewSettingsList } from '#/new-ui/settings/new-settings-list'

import { textOf } from '#/lib/text/text'
import newHomeText from '#/text/new-home.gen'

const say = textOf(newHomeText)

export const Route = createFileRoute('/new_/settings')({
  head: () => ({ meta: [{ title: say('menu.settings') }] }),
  component: () => (
    <NewFrame title={say('menu.settings')}>
      <NewSettingsList />
    </NewFrame>
  ),
})
