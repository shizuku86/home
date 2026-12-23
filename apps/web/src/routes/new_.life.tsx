import { createFileRoute } from '@tanstack/react-router'

import { LifePage } from '#/new-ui/life/life-page'

import { textOf } from '#/lib/text/text'
import newLifeText from '#/text/new-life.gen'

const say = textOf(newLifeText)

export const Route = createFileRoute('/new_/life')({
  head: () => ({ meta: [{ title: say('title') }] }),
  component: () => <LifePage />,
})
