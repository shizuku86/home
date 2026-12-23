import { createFileRoute } from '@tanstack/react-router'

import { UtilitiesPage } from '#/new-ui/utilities/utilities-page'

import { textOf } from '#/lib/text/text'
import newUtilitiesText from '#/text/new-utilities.gen'

const say = textOf(newUtilitiesText)

export const Route = createFileRoute('/new_/utilities')({
  head: () => ({ meta: [{ title: say('title') }] }),
  component: () => <UtilitiesPage />,
})
