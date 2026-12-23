import { useState } from 'react'
import { Link } from '@tanstack/react-router'
import { CalendarDays, Link as LinkIcon } from 'lucide-react'

import { Avatar } from '#/components/avatar'
import { portfolioOrigin } from '#/lib/personas/persona'
import { currentLanguage } from '#/lib/text/language'
import { cn } from '#/lib/utils'
import { useNewAccount } from '../new-account-context'
import { newButtonLook } from '../new-button-look'
import { useShownAccount } from '../use-shown-account'
import { ProfileEditDialog } from './profile-edit-dialog'
import { useFollowCounts } from './use-follow-counts'

import { textOf } from '#/lib/text/text'
import newProfileText from '#/text/new-profile.gen'

const say = textOf(newProfileText)

/**
 * The top of the profile, as Twitter's: the header image, the icon over
 * its foot, editing on the right, then the name, the ID, the
 * self-introduction, where the public page is and since when, and the
 * follow counts. Shows the account acted as.
 */
export function ProfileHeader() {
  const account = useNewAccount()
  const shown = useShownAccount()
  const ready = account.personas !== undefined
  const counts = useFollowCounts(account.acting, ready)
  const [editing, setEditing] = useState(false)
  if (!shown) return null
  const { persona, name, icon, user } = shown
  const joined = persona?.first
    ? new Intl.DateTimeFormat(currentLanguage(), {
        year: 'numeric',
        month: 'long',
      }).format(new Date(user.createdAt))
    : undefined
  return (
    <section aria-label={name}>
      {/* No header images yet: a plain band in their place. */}
      <div
        role="img"
        aria-label={say('banner')}
        className="aspect-[3/1] bg-n-line"
      />
      <div className="px-4">
        <div className="flex items-start justify-between">
          <Avatar
            name={name}
            url={icon}
            className="-mt-[min(12.5vw,67px)] size-[min(25vw,134px)] border-4 border-n-bg bg-n-surface text-n-3xl text-n-muted"
          />
          {/* Edits the account shown; kept out of reach until it is known
              whose profile this is. */}
          <button
            type="button"
            aria-haspopup="dialog"
            disabled={!persona}
            className={newButtonLook(
              'secondary',
              cn('mt-3 h-9 px-4', !persona && 'invisible'),
            )}
            onClick={() => setEditing(true)}
          >
            {say('edit')}
          </button>
        </div>
        <div className="mt-3">
          <p className="text-n-xl leading-tight font-extrabold">{name}</p>
          {/* The line is kept while the ID is read, so nothing moves. */}
          <p className={cn('text-n-muted', !persona && 'invisible')}>
            {say('handle', { handle: persona?.handle ?? 'id' })}
          </p>
        </div>
        <p
          className={cn(
            'mt-3 leading-[1.6] whitespace-pre-line [overflow-wrap:anywhere]',
            !persona?.bio && 'text-n-muted',
            !persona && 'invisible',
          )}
        >
          {persona?.bio || say('bio-empty')}
        </p>
        <div className="mt-3 flex flex-wrap gap-x-3 gap-y-1 text-n-muted">
          {persona?.public && (
            <a
              href={`${portfolioOrigin}/@${persona.handle}`}
              aria-label={say('public-page')}
              className="flex items-center gap-1 text-n-accent hover:underline"
            >
              <LinkIcon aria-hidden="true" className="size-4 text-n-muted" />
              {`${new URL(portfolioOrigin).host}/@${persona.handle}`}
            </a>
          )}
          {joined && (
            <span className="flex items-center gap-1">
              <CalendarDays aria-hidden="true" className="size-4" />
              {say('joined', { month: joined })}
            </span>
          )}
        </div>
        <div
          className={cn('mt-3 flex gap-5 text-n-sm', !counts && 'invisible')}
        >
          {(['following', 'followers'] as const).map((kind) => (
            <Link
              key={kind}
              to={`/new/profile/${kind}`}
              className="hover:underline"
            >
              <span className="font-bold text-n-ink">
                {counts?.[kind] ?? 0}
              </span>{' '}
              <span className="text-n-muted">{say(kind)}</span>
            </Link>
          ))}
        </div>
      </div>
      {editing && persona && (
        <ProfileEditDialog
          persona={persona.first ? undefined : persona.id}
          onClose={() => setEditing(false)}
          onSaved={(whole) => {
            account.reload()
            if (whole) setEditing(false)
          }}
        />
      )}
    </section>
  )
}
