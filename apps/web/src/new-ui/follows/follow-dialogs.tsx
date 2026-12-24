import { Link } from '@tanstack/react-router'

import { useKeyring } from '#/lib/keys/keyring-context'
import type { Person } from '#/lib/shelf/person'
import { NewUnlockForm } from '../keys/new-unlock-form'
import { NewButton } from '../new-button'
import { newButtonLook } from '../new-button-look'
import { NewDialog } from '../new-dialog'

import { textOf } from '#/lib/text/text'
import newFollowsText from '#/text/new-follows.gen'

const say = textOf(newFollowsText)

/**
 * What can be ended with someone, each with what it means: following them
 * (or having asked to), and their following. Opened from ⋯ on their row.
 */
export function FollowManageDialog({
  person,
  busy,
  error,
  onUnfollow,
  onRemove,
  onClose,
}: {
  person: Person
  busy: boolean
  error: string | undefined
  onUnfollow: () => void
  onRemove: () => void
  onClose: () => void
}) {
  return (
    <NewDialog
      title={say('manage.title', { name: person.name })}
      closable={!busy}
      onClose={onClose}
    >
      <div className="divide-y divide-n-line">
        {person.following !== 'none' && (
          <Choice
            note={say(`manage.${person.following}-note`)}
            label={say(`manage.${person.following}`)}
            busy={busy}
            onClick={onUnfollow}
          />
        )}
        {person.follower === 'accepted' && (
          <Choice
            note={say('manage.remove-note')}
            label={say('manage.remove')}
            busy={busy}
            onClick={onRemove}
          />
        )}
      </div>
      {error && (
        <p role="alert" className="py-2 text-n-sm text-n-danger">
          {error}
        </p>
      )}
    </NewDialog>
  )
}

function Choice({
  note,
  label,
  busy,
  onClick,
}: {
  note: string
  label: string
  busy: boolean
  onClick: () => void
}) {
  return (
    <div className="flex flex-col items-start gap-3 py-4">
      <p className="leading-[1.6]">{note}</p>
      <NewButton look="secondary" disabled={busy} onClick={onClick}>
        {label}
      </NewButton>
    </div>
  )
}

/**
 * Following and accepting keep the other person's keys, so they need one's
 * own open: asks for the password. Without keys yet, the current page
 * makes them.
 */
export function FollowUnlockDialog({ onClose }: { onClose: () => void }) {
  const { status } = useKeyring()
  return (
    <NewDialog title={say('unlock.title')} onClose={onClose}>
      {/* Kept while the store is made after unlocking. */}
      {(status === 'locked' || status === 'unlocked') && <NewUnlockForm />}
      <div className="mt-6 border-t border-n-line py-4">
        <p className="text-n-sm text-n-muted">{say('unlock.elsewhere')}</p>
        <Link
          to="/old/people"
          className={newButtonLook('secondary', 'mt-3 h-9 px-4 text-n-sm')}
        >
          {say('unlock.link')}
        </Link>
      </div>
    </NewDialog>
  )
}
