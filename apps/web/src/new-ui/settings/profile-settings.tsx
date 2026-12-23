import { useState } from 'react'

import { Avatar } from '#/components/avatar'
import { cn } from '#/lib/utils'
import { useNewAccount } from '../new-account-context'
import { newButtonLook } from '../new-button-look'
import { ProfileEditDialog } from '../profile/profile-edit-dialog'
import { useShownAccount } from '../use-shown-account'
import { SettingsSection } from './settings-section'

import { textOf } from '#/lib/text/text'
import newSettingsText from '#/text/new-settings.gen'
import newProfileEditText from '#/text/new-profile-edit.gen'

const say = textOf(newSettingsText)
const sayEdit = textOf(newProfileEditText)

/**
 * プロフィール: the account acted as, as others see it (icon, name, ID,
 * self-introduction), and プロフィールを編集 opening Twitter's window.
 * The other accounts are edited from アカウント.
 */
export function ProfileSettings() {
  const account = useNewAccount()
  const shown = useShownAccount()
  const [editing, setEditing] = useState(false)
  const [notice, setNotice] = useState('')
  if (!shown) return null
  const { persona, name, icon } = shown
  return (
    <SettingsSection title={say('profile')} lead={say('profile.lead')}>
      <div className="mt-3 flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <Avatar
            name={name}
            url={icon}
            className="size-14 bg-n-surface text-n-xl text-n-muted"
          />
          <div className="min-w-0">
            <p className="font-bold [overflow-wrap:anywhere]">{name}</p>
            <p
              className={cn('text-n-sm text-n-muted', !persona && 'invisible')}
            >
              @{persona?.handle ?? 'id'}
            </p>
          </div>
        </div>
        {/* Kept out of reach until it is known whose profile this is. */}
        <button
          type="button"
          aria-haspopup="dialog"
          disabled={!persona}
          className={newButtonLook('secondary', 'h-9 shrink-0 px-4 text-n-sm')}
          onClick={() => {
            setNotice('')
            setEditing(true)
          }}
        >
          {sayEdit('title')}
        </button>
      </div>
      <p
        className={cn(
          'mt-3 leading-[1.6] whitespace-pre-line [overflow-wrap:anywhere]',
          !persona?.bio && 'text-n-muted',
          !persona && 'invisible',
        )}
      >
        {persona?.bio || say('profile.bio-empty')}
      </p>
      <p role="status" className="mt-2 min-h-5 text-n-sm text-n-muted">
        {notice}
      </p>
      {editing && persona && (
        <ProfileEditDialog
          persona={persona.first ? undefined : persona.id}
          onClose={() => setEditing(false)}
          onSaved={(whole) => {
            account.reload()
            if (!whole) return
            setEditing(false)
            setNotice(sayEdit('saved'))
          }}
        />
      )}
    </SettingsSection>
  )
}
