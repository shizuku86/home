import { createFileRoute } from '@tanstack/react-router'

import { ConsultPage } from '#/new-ui/consult/consult-page'
import { NewFrame } from '#/new-ui/new-frame'

import { textOf } from '#/lib/text/text'
import consultText from '#/text/consult.gen'

const say = textOf(consultText)

export const Route = createFileRoute('/life_/consult')({
  head: () => ({ meta: [{ title: say('title') }] }),
  component: Consult,
})

/** AI に相談, opened from 生活 (docs/consult.md). */
function Consult() {
  return (
    <NewFrame back="/life" title={say('title')}>
      <ConsultPage />
    </NewFrame>
  )
}
