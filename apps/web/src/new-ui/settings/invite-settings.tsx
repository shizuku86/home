import { useCallback, useEffect, useState } from 'react'
import { Check, Copy, UserPlus } from 'lucide-react'

import { authClient } from '#/lib/auth-client'
import { errorText } from '#/lib/error-text'
import {
  cancelInvite,
  createInvite,
  inviteUrl,
  listInvites,
} from '#/lib/invites'
import type { ServerInvite } from '#/lib/invites'
import { cn } from '#/lib/utils'
import { newButtonLook } from '../new-button-look'
import { NewDialog } from '../new-dialog'
import { SettingsSection } from './settings-section'

import { textOf } from '#/lib/text/text'
import newSettingsText from '#/text/new-settings.gen'

const say = textOf(newSettingsText)

const dateText = (at: number) =>
  new Date(at).toLocaleDateString('ja-JP', { month: 'long', day: 'numeric' })

/**
 * 招待: a link to send, from which one person can make an account (7
 * days). The link made is shown in a window; the unused ones are listed,
 * each taken back after asking; and who came by one.
 */
export function InviteSettings() {
  const session = authClient.useSession()
  const user = session.data?.user.id
  const [invites, setInvites] = useState<ServerInvite[]>()
  const [made, setMade] = useState<string>()
  const [toCancel, setToCancel] = useState<string>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const load = useCallback(async () => {
    try {
      setInvites((await listInvites()).invites)
    } catch (cause) {
      setError(errorText(cause))
    }
  }, [])
  useEffect(() => {
    setInvites(undefined)
    setMade(undefined)
    setToCancel(undefined)
    if (user) void load()
  }, [user, load])
  if (!user) return null

  const make = async () => {
    setBusy(true)
    setError('')
    setNotice('')
    try {
      const { id } = await createInvite(user)
      setMade(inviteUrl(id))
      await load()
    } catch (cause) {
      setError(errorText(cause))
    }
    setBusy(false)
  }

  const now = Date.now()
  const open = invites?.filter((i) => !i.usedAt && i.expiresAt > now) ?? []
  const used = invites?.filter((i) => i.usedAt) ?? []

  return (
    <SettingsSection title={say('invites')} lead={say('invites.lead')}>
      <button
        type="button"
        aria-haspopup="dialog"
        disabled={busy}
        className={newButtonLook('primary', 'mt-3 h-9 gap-1.5 px-4 text-n-sm')}
        onClick={() => void make()}
      >
        <UserPlus aria-hidden="true" className="size-4" />
        {say('invites.make')}
      </button>
      <p
        role={error ? 'alert' : 'status'}
        className={cn(
          'mt-2 min-h-5 text-n-sm',
          error ? 'text-n-danger' : 'text-n-muted',
        )}
      >
        {error || notice}
      </p>

      <h4 className="mt-3 text-n-sm font-bold">{say('invites.open')}</h4>
      {invites && open.length === 0 && (
        <p className="mt-1 text-n-sm text-n-muted">
          {say('invites.open-none')}
        </p>
      )}
      {open.length > 0 && (
        <ul aria-label={say('invites.open')} className="mt-2 grid gap-2">
          {open.map((invite) => (
            <li
              key={invite.id}
              className="rounded-xl border border-n-line px-3 py-2 text-n-sm"
            >
              <p className="font-mono break-all">{inviteUrl(invite.id)}</p>
              <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2">
                <span className="text-n-xs text-n-muted">
                  {say('invites.until', { date: dateText(invite.expiresAt) })}
                </span>
                <span className="flex gap-2">
                  <CopyButton text={inviteUrl(invite.id)} />
                  <button
                    type="button"
                    aria-haspopup="dialog"
                    disabled={busy}
                    className={newButtonLook('secondary', 'h-8 px-3 text-n-xs')}
                    onClick={() => {
                      setNotice('')
                      setToCancel(invite.id)
                    }}
                  >
                    {say('invites.cancel')}
                  </button>
                </span>
              </div>
            </li>
          ))}
        </ul>
      )}

      {used.length > 0 && (
        <>
          <h4 className="mt-5 text-n-sm font-bold">{say('invites.used')}</h4>
          <ul aria-label={say('invites.used')} className="mt-2 grid gap-1">
            {used.map((invite) => (
              <li key={invite.id} className="text-n-sm">
                {invite.invitee?.name ?? say('invites.deleted')}
                <span className="ml-2 text-n-muted">
                  {new Date(invite.usedAt ?? 0).toLocaleDateString('ja-JP')}
                </span>
              </li>
            ))}
          </ul>
        </>
      )}

      {made && (
        <NewDialog
          title={say('invites.made-title')}
          description={say('invites.made-note')}
          onClose={() => setMade(undefined)}
        >
          <div className="flex items-center gap-2">
            <p
              data-testid="invite-url"
              className="min-w-0 flex-1 rounded-lg bg-n-surface px-3 py-2 font-mono text-n-sm break-all select-all"
            >
              {made}
            </p>
            <CopyButton text={made} />
          </div>
        </NewDialog>
      )}
      {toCancel && (
        <CancelDialog
          onClose={() => setToCancel(undefined)}
          onCancel={async () => {
            await cancelInvite(toCancel, user)
            setToCancel(undefined)
            setNotice(say('invites.cancelled'))
            await load()
          }}
        />
      )}
    </SettingsSection>
  )
}

/** Copies a link; says so once copied. */
function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false)
  return (
    <button
      type="button"
      className={newButtonLook('secondary', 'h-8 gap-1.5 px-3 text-n-xs')}
      onClick={() =>
        void navigator.clipboard.writeText(text).then(() => setCopied(true))
      }
    >
      {copied ? (
        <Check aria-hidden="true" className="size-3.5" />
      ) : (
        <Copy aria-hidden="true" className="size-3.5" />
      )}
      {copied ? say('invites.copied') : say('invites.copy')}
    </button>
  )
}

/** Taking a link back: asked first; not closed while it is taken back. */
function CancelDialog({
  onClose,
  onCancel,
}: {
  onClose: () => void
  onCancel: () => Promise<void>
}) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const cancel = async () => {
    setBusy(true)
    setError('')
    try {
      await onCancel()
    } catch (cause) {
      setError(errorText(cause))
      setBusy(false)
    }
  }
  return (
    <NewDialog
      title={say('invites.cancel-title')}
      closable={!busy}
      onClose={onClose}
      footer={
        <>
          <button
            type="button"
            disabled={busy}
            className={newButtonLook('secondary', 'h-9 px-4 text-n-sm')}
            onClick={onClose}
          >
            {say('accounts.cancel')}
          </button>
          <button
            type="button"
            disabled={busy}
            className={newButtonLook(
              'primary',
              'h-9 bg-n-danger px-4 text-n-sm',
            )}
            onClick={() => void cancel()}
          >
            {busy ? say('invites.cancelling') : say('invites.cancel-confirm')}
          </button>
        </>
      }
    >
      <p className="text-n-sm">{say('invites.cancel-body')}</p>
      {error && (
        <p role="alert" className="mt-3 text-n-sm text-n-danger">
          {error}
        </p>
      )}
    </NewDialog>
  )
}
