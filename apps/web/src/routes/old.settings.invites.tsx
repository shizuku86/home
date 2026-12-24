import { createFileRoute } from '@tanstack/react-router'
import { useCallback, useEffect, useState } from 'react'
import { Check, Copy, UserPlus } from 'lucide-react'
import { BackLink } from '#/components/back-link'
import { SignInRequired } from '#/components/sign-in-required'
import { PageLoading } from '#/components/loading'
import { Button } from '#/components/ui/button'
import { authClient } from '#/lib/auth-client'
import {
  cancelInvite,
  createInvite,
  inviteUrl,
  listInvites,
} from '#/lib/invites'
import type { ServerInvite } from '#/lib/invites'
import { errorText } from '#/lib/error-text'
import { FormAlert } from '#/components/form-alert'

import { textOf } from '#/lib/text/text'
import settingsText from '#/text/settings.gen'

const say = textOf(settingsText)
export const Route = createFileRoute('/old/settings/invites')({
  component: Invites,
})

function Invites() {
  const session = authClient.useSession()
  const user = session.data?.user.id
  const [invites, setInvites] = useState<ServerInvite[]>()
  const [created, setCreated] = useState<string>()
  const [copied, setCopied] = useState(false)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<string>()

  const load = useCallback(async () => {
    try {
      setInvites((await listInvites()).invites)
    } catch (cause) {
      setMessage(errorText(cause))
    }
  }, [])
  useEffect(() => {
    if (user) void load()
  }, [user, load])

  if (session.isPending)
    return <PageLoading label={say('settings-index.label')} />
  if (!user) return <SignInRequired />

  async function create() {
    if (!user) return
    setBusy(true)
    setMessage(undefined)
    setCopied(false)
    try {
      const { id } = await createInvite(user)
      setCreated(inviteUrl(id))
      await load()
    } catch (cause) {
      setMessage(errorText(cause))
    }
    setBusy(false)
  }

  async function cancel(id: string) {
    if (!user) return
    setBusy(true)
    try {
      await cancelInvite(id, user)
      await load()
    } catch (cause) {
      setMessage(errorText(cause))
    }
    setBusy(false)
  }

  const now = Date.now()
  const open = invites?.filter((i) => !i.usedAt && i.expiresAt > now) ?? []
  const used = invites?.filter((i) => i.usedAt) ?? []

  return (
    <main className="mx-auto max-w-2xl px-6 py-12">
      <BackLink to="/old/settings">{say('back')}</BackLink>
      <h1 className="mt-1 text-3xl font-semibold tracking-tight">
        {say('settings-invites.h1')}
      </h1>
      <p className="mt-3 text-sm text-muted-foreground">
        {say('settings-invites.p')}
      </p>

      <section className="mt-8 rounded-2xl border p-6">
        <Button onClick={() => void create()} disabled={busy}>
          <UserPlus />
          {say('settings-invites.button')}
        </Button>
        {created && (
          <div className="mt-4 flex items-center gap-2">
            <p
              data-testid="invite-url"
              className="min-w-0 flex-1 rounded-lg bg-muted px-3 py-2 font-mono text-sm break-all select-all"
            >
              {created}
            </p>
            <Button
              variant="outline"
              onClick={() => {
                void navigator.clipboard.writeText(created).then(() => {
                  setCopied(true)
                })
              }}
            >
              {copied ? <Check /> : <Copy />}
              {copied
                ? say('settings-invites.button-2')
                : say('settings-invites.button-3')}
            </Button>
          </div>
        )}
        <FormAlert className="mt-4" message={message} />
      </section>

      {open.length > 0 && (
        <section className="mt-6">
          <h2 className="font-semibold">{say('settings-invites.h2')}</h2>
          <ul className="mt-3 divide-y rounded-2xl border">
            {open.map((invite) => (
              <li
                key={invite.id}
                className="flex items-center justify-between gap-4 px-4 py-3 text-sm"
              >
                <span className="min-w-0 font-mono break-all">
                  {inviteUrl(invite.id)}
                </span>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={busy}
                  onClick={() => void cancel(invite.id)}
                >
                  {say('settings-invites.button-4')}
                </Button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {used.length > 0 && (
        <section className="mt-6">
          <h2 className="font-semibold">{say('settings-invites.h2-2')}</h2>
          <ul className="mt-3 divide-y rounded-2xl border">
            {used.map((invite) => (
              <li key={invite.id} className="px-4 py-3 text-sm">
                {invite.invitee?.name ?? say('settings-invites.li')}
                <span className="ml-2 text-muted-foreground">
                  {new Date(invite.usedAt ?? 0).toLocaleDateString('ja-JP')}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </main>
  )
}
