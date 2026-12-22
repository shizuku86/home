import { createFileRoute } from '@tanstack/react-router'

import { FollowPage } from '#/new-ui/follows/follow-page'
import { NewFrame } from '#/new-ui/new-frame'
import { ShownHandle, ShownName } from '#/new-ui/profile/shown-account'

import { textOf } from '#/lib/text/text'
import newFollowsText from '#/text/new-follows.gen'

const say = textOf(newFollowsText)

export const Route = createFileRoute('/new_/profile_/following')({
  head: () => ({ meta: [{ title: say('title.following') }] }),
  component: NewFollowing,
})

/** The new profile's following (試作, docs/new-ui.md). */
function NewFollowing() {
  return (
    <NewFrame
      back="/new/profile"
      title={<ShownName />}
      subtitle={<ShownHandle />}
    >
      <FollowPage list="following" />
    </NewFrame>
  )
}
