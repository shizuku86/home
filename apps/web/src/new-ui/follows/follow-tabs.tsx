import { Link } from '@tanstack/react-router'

import { cn } from '#/lib/utils'
import { followLists } from './follow-lists'
import type { FollowList } from './follow-lists'

import { textOf } from '#/lib/text/text'
import newFollowsText from '#/text/new-follows.gen'

const say = textOf(newFollowsText)

/** The two lists, as the profile's tabs: links, the open one underlined. */
export function FollowTabs({ open }: { open: FollowList }) {
  return (
    <nav aria-label={say('tabs')} className="flex border-b border-n-line">
      {followLists.map((list) => (
        <Link
          key={list}
          to={`/new/profile/${list}`}
          replace
          aria-current={list === open ? 'page' : undefined}
          className={cn(
            'flex flex-1 justify-center hover:bg-n-surface focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-n-accent',
            list === open ? 'font-bold text-n-ink' : 'text-n-muted',
          )}
        >
          <span
            className={cn(
              'border-b-4 py-4',
              list === open ? 'border-n-accent' : 'border-transparent',
            )}
          >
            {say(`tab.${list}`)}
          </span>
        </Link>
      ))}
    </nav>
  )
}
