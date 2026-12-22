import { createFileRoute } from '@tanstack/react-router'

import { MonologueThread } from '#/new-ui/monologue/monologue-pages'
import { NewFrame } from '#/new-ui/new-frame'

import { textOf } from '#/lib/text/text'
import newMonologueText from '#/text/new-monologue.gen'

const say = textOf(newMonologueText)

export const Route = createFileRoute('/new_/profile_/monologue/$postId')({
  head: () => ({ meta: [{ title: say('thread') }] }),
  component: NewMonologueThread,
})

/** One ひとりごと post and its answers (試作, docs/new-ui.md). */
function NewMonologueThread() {
  const { postId } = Route.useParams()
  return (
    <NewFrame back="/new/profile" title={say('thread')}>
      <MonologueThread postId={postId} />
    </NewFrame>
  )
}
