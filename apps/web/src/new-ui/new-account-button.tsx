import { Link } from '@tanstack/react-router'
import { Ellipsis } from 'lucide-react'
import { useCallback, useRef, useState } from 'react'

import { Avatar } from '#/components/avatar'
import type { useActingAccount } from '#/lib/acting-account'
import { authClient } from '#/lib/auth-client'
import { useMyProfile } from '#/lib/profile/my-profile'
import { cn } from '#/lib/utils'
import { NewAccountSwitcher } from './new-account-switcher'

import { textOf } from '#/lib/text/text'
import newHomeText from '#/text/new-home.gen'

const say = textOf(newHomeText)

/**
 * The account acted as: its icon (with the name and ID when wide) opens the
 * profile, and ⋯ lists the accounts to switch to (the same choice as the
 * みんな page's, kept for the tab).
 * - `wide`: a long capsule at the foot of the left column, ⋯ on its right.
 * - `column`: the narrow left column; the icon over ⋯.
 * - `bar`: the bar at the top of a phone; the icon beside ⋯.
 */
export function NewAccountButton({
  account,
  layout,
}: {
  /** The frame's one choice, shared by every capsule it shows. */
  account: ReturnType<typeof useActingAccount>
  layout: 'wide' | 'column' | 'bar'
}) {
  const user = authClient.useSession().data?.user
  const profile = useMyProfile(user?.id)
  const [open, setOpen] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  const more = useRef<HTMLButtonElement>(null)
  const close = useCallback((refocus: boolean) => {
    setOpen(false)
    if (refocus) more.current?.focus()
  }, [])
  if (!user) return null
  const main = account.personas?.find((p) => p.first)
  const acting = account.personas?.find((p) => p.id === account.acting) ?? main
  const name = acting?.name ?? profile?.name ?? user.name
  const icon = acting ? acting.iconUrl : profile?.iconUrl
  const wide = layout === 'wide'
  return (
    <div
      ref={root}
      className={cn(
        'relative flex items-center',
        wide && 'rounded-full hover:bg-n-surface',
        layout === 'column' && 'flex-col gap-1',
      )}
    >
      <Link
        to="/people/me"
        aria-label={say('account.label', { name })}
        className={cn(
          'flex min-w-0 items-center gap-3 rounded-full focus-visible:outline-2 focus-visible:outline-n-accent',
          wide ? 'flex-1 p-3' : 'p-1 hover:bg-n-surface',
        )}
      >
        <Avatar
          name={name}
          url={icon}
          className={cn('bg-n-line text-n-muted', layout === 'bar' && 'size-8')}
        />
        {wide && (
          <span className="min-w-0 flex-1 leading-tight">
            <span className="block truncate font-bold">{name}</span>
            {/* The line is kept while the ID is read, so nothing moves. */}
            <span
              className={cn(
                'block truncate text-n-muted',
                !acting && 'invisible',
              )}
            >
              @{acting?.handle ?? 'id'}
            </span>
          </span>
        )}
      </Link>
      <button
        ref={more}
        type="button"
        aria-label={say('account.more')}
        aria-haspopup="menu"
        aria-expanded={open}
        disabled={!account.personas}
        className={cn(
          'flex shrink-0 items-center justify-center rounded-full hover:bg-n-line focus-visible:outline-2 focus-visible:outline-n-accent disabled:opacity-40',
          wide ? 'mr-2 size-9' : 'size-8',
        )}
        onClick={() => setOpen(true)}
      >
        <Ellipsis aria-hidden="true" className="size-5" />
      </button>
      {open && account.personas && (
        <NewAccountSwitcher
          personas={account.personas}
          current={acting?.id}
          root={root}
          placement={wide ? 'above-wide' : layout === 'bar' ? 'below' : 'above'}
          onChoose={(persona) => {
            account.choose(persona.first ? undefined : persona.id)
            close(true)
          }}
          onClose={close}
        />
      )}
    </div>
  )
}
