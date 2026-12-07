import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { AuthCard, inputClassName } from '#/components/auth-card'
import { PageLoading } from '#/components/loading'
import { Button } from '#/components/ui/button'
import { authClient } from '#/lib/auth-client'
import { errorText } from '#/lib/error-text'
import { fetchInvite, redeemInvite } from '#/lib/invites'
import { deriveLogin, rememberLogin } from '#/lib/login-secrets'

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
    if (password.length < 12)
      return setMessage('パスワードは12文字以上にしてください。')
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
      setMessage(
        errorText(
          cause,
          '登録できませんでした。通信を確かめて、もう一度お試しください。',
        ),
      )
      setBusy(false)
    }
  }

  if (inviter === undefined) return <PageLoading label="確認中…" />
  if (inviter === null)
    return (
      <AuthCard
        eyebrow="shizuku86 home"
        title="この招待は使えません"
        description="使用済み、期限切れ、または取り消された招待です。招待した人に、新しいリンクを頼んでください。"
      >
        <span />
      </AuthCard>
    )
  return (
    <AuthCard
      eyebrow="shizuku86 home"
      title="アカウントを作る"
      description={`${inviter}さんからの招待です。`}
    >
      <form className="space-y-4" onSubmit={submit}>
        <label className="block space-y-1.5 text-sm font-medium">
          表示名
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
          メールアドレス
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
          パスワード（12文字以上）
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
        {message && (
          <p role="alert" className="text-sm text-destructive">
            {message}
          </p>
        )}
        <Button className="w-full" type="submit" disabled={busy}>
          {busy ? '作成中…' : 'アカウントを作る'}
        </Button>
      </form>
    </AuthCard>
  )
}
