import { Link } from '@tanstack/react-router'

import { cn } from '#/lib/utils'
import { profileTabs } from './profile-tab'
import type { ProfileTab } from './profile-tab'

import { textOf } from '#/lib/text/text'
import newProfileText from '#/text/new-profile.gen'

const say = textOf(newProfileText)

/**
 * The parts of the profile, as Twitter's tabs: each is a link (pressing
 * the open one again changes nothing), the open one underlined.
 */
export function ProfileTabs({ open }: { open: ProfileTab }) {
  return (
    <nav aria-label={say('tabs')} className="mt-4 flex border-b border-n-line">
      {profileTabs.map((tab) => (
        <Link
          key={tab}
          to="/new/profile"
          search={{ tab }}
          replace
          aria-current={tab === open ? 'page' : undefined}
          className={cn(
            'flex flex-1 justify-center hover:bg-n-surface focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-n-accent',
            tab === open ? 'font-bold text-n-ink' : 'text-n-muted',
          )}
        >
          <span
            className={cn(
              'border-b-4 py-4',
              tab === open ? 'border-n-accent' : 'border-transparent',
            )}
          >
            {say(`tab.${tab}`)}
          </span>
        </Link>
      ))}
    </nav>
  )
}
