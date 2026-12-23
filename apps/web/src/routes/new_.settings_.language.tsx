import { createFileRoute } from '@tanstack/react-router'

import { NewSettingsPage } from '#/new-ui/settings/new-settings-page'

import { textOf } from '#/lib/text/text'
import newSettingsText from '#/text/new-settings.gen'

const say = textOf(newSettingsText)

export const Route = createFileRoute('/new_/settings_/language')({
  head: () => ({ meta: [{ title: say('language') }] }),
  component: () => <NewSettingsPage open="language" />,
})
