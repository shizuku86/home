import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { AuthCard, inputClassName } from '#/components/auth-card'
import { PageLoading } from '#/components/loading'
import { Button } from '#/components/ui/button'
import { authClient } from '#/lib/auth-client'
import { errorText } from '#/lib/error-text'
import { fetchInvite, redeemInvite } from '#/lib/invites'
import { deriveLogin, rememberLogin } from '#/lib/login/password-login'
import { FormAlert } from '#/components/form-alert'

import { textOf } from '#/lib/text/text'
import invitesText from '#/text/invites.gen'

const say = textOf(invitesText)
// Signing up with an invite link: the link is all it takes.

export const Route = createFileRoute('/i/$id')({ component: Invite })

function Invite() {
  const { id } = Route.useParams()
  const navigate = useNavigate()
  const session = authClient.useSession()
  const [inviter, setInviter] = useState<string | null>()
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<string>()

  useEffect(() => {
    let current = true
    fetchInvite(id)
      .then((invite) => {
        if (current) setInviter(invite.inviter)
      })
      .catch(() => {
        if (current) setInviter(null)
      })
    return () => {
      current = false
    }
  }, [id])

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (password.length < 12) return setMessage(say('i-id.set-message'))
    setBusy(true)
    setMessage(undefined)
    try {
      // The password itself is not sent (login-secrets.ts).
      const secrets = await deriveLogin(email, password)
      const { userId } = await redeemInvite(id, {
        name,
        email,
        password: secrets.auth,
      })
      rememberLogin(userId, secrets)
      await session.refetch()
      await navigate({ to: '/library' })
    } catch (cause) {
      setMessage(errorText(cause, say('i-id.error-text')))
      setBusy(false)
    }
  }

  if (inviter === undefined) return <PageLoading label={say('i-id.label')} />
  if (inviter === null)
    return (
      <AuthCard
        eyebrow="shizuku86 home"
        title={say('i-id.title')}
        description={say('i-id.description')}
      >
        <span />
      </AuthCard>
    )
  return (
    <AuthCard
      eyebrow="shizuku86 home"
      title={say('i-id.button-2')}
      description={say('i-id.description-2', { inviter })}
    >
      <form className="space-y-4" onSubmit={submit}>
        <label className="block space-y-1.5 text-sm font-medium">
          {say('i-id.label-2')}
          <input
            className={inputClassName}
            value={name}
            onChange={(e) => setName(e.target.value)}
            autoComplete="nickname"
            maxLength={100}
            required
          />
        </label>
        <label className="block space-y-1.5 text-sm font-medium">
          {say('i-id.label-3')}
          <input
            className={inputClassName}
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            autoComplete="email"
            required
          />
        </label>
        <label className="block space-y-1.5 text-sm font-medium">
          {say('i-id.label-4')}
          <input
            className={inputClassName}
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="new-password"
            minLength={12}
            maxLength={128}
            required
          />
        </label>
        <FormAlert message={message} />
        <Button className="w-full" type="submit" disabled={busy}>
          {busy ? say('i-id.button') : say('i-id.button-2')}
        </Button>
      </form>
    </AuthCard>
  )
}
