import { createFileRoute } from '@tanstack/react-router'

import {
  MarkedPosts,
  ProfileMonologue,
} from '#/new-ui/monologue/monologue-pages'
import { NewFrame } from '#/new-ui/new-frame'
import { ProfileHeader } from '#/new-ui/profile/profile-header'
import { parseProfileTab } from '#/new-ui/profile/profile-tab'
import type { ProfileTab } from '#/new-ui/profile/profile-tab'
import { ProfileTabs } from '#/new-ui/profile/profile-tabs'
import { useShownAccount } from '#/new-ui/use-shown-account'

import { textOf } from '#/lib/text/text'
import newProfileText from '#/text/new-profile.gen'

const say = textOf(newProfileText)

export const Route = createFileRoute('/new_/profile')({
  head: () => ({ meta: [{ title: say('title') }] }),
  validateSearch: (search: Record<string, unknown>): { tab?: ProfileTab } => {
    const tab = parseProfileTab(search.tab)
    return tab === 'monologue' ? {} : { tab }
  },
  component: NewProfile,
})

/**
 * The new profile (試作, docs/new-ui.md), as Twitter's: of the account
 * acted as, switched on ⋯ in the capsule.
 */
function NewProfile() {
  const open = parseProfileTab(Route.useSearch().tab)
  return (
    <NewFrame back="/new" title={<ShownName />} subtitle={<ShownHandle />}>
      <ProfileHeader />
      <ProfileTabs open={open} />
      {open === 'monologue' ? (
        <ProfileMonologue />
      ) : open === 'liked' || open === 'bookmarked' ? (
        <MarkedPosts mark={open} />
      ) : (
        <p className="px-4 py-12 text-center leading-[1.8] text-n-muted">
          {say(`coming.${open}`)}
        </p>
      )}
    </NewFrame>
  )
}

function ShownName() {
  return useShownAccount()?.name
}

function ShownHandle() {
  const persona = useShownAccount()?.persona
  return (
    <span className={persona ? undefined : 'invisible'}>
      {say('handle', { handle: persona?.handle ?? 'id' })}
    </span>
  )
}
