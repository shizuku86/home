import { createFileRoute } from '@tanstack/react-router'

import { TextSizeChoice } from '#/new-ui/accessibility/text-size-choice'
import { NewFrame } from '#/new-ui/new-frame'

import { textOf } from '#/lib/text/text'
import newSettingsText from '#/text/new-settings.gen'

const say = textOf(newSettingsText)

export const Route = createFileRoute('/new_/settings_/accessibility')({
  head: () => ({ meta: [{ title: say('accessibility') }] }),
  component: () => (
    <NewFrame back="/new/settings" title={say('accessibility')}>
      <TextSizeChoice />
    </NewFrame>
  ),
})
