import { createFileRoute, Link, useNavigate } from '@tanstack/react-router'
import { useState } from 'react'
import type { FormEvent } from 'react'
import { AuthCard, inputClassName } from '#/components/auth-card'
import { Button } from '#/components/ui/button'
import { authClient } from '#/lib/auth-client'
import { deriveLogin, markDerived, rememberLogin } from '#/lib/login-secrets'

export const Route = createFileRoute('/setup')({ component: Setup })

function Setup() {
  const navigate = useNavigate()
  const [name, setName] = useState('shizuku86')
  const [password, setPassword] = useState('')
  const [confirmation, setConfirmation] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<string>()
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (password !== confirmation)
      return setMessage('確認用パスワードが一致しません。')
    if (password.length < 12)
      return setMessage('パスワードは12文字以上にしてください。')
    setBusy(true)
    setMessage(undefined)
    const email = 'home@shizuku86.com'
    // Sent as the derived value, as every login does (login-secrets.ts).
    const secrets = await deriveLogin(email, password)
    const result = await authClient.signUp.email({
      name,
      email,
      password: secrets.auth,
    })
    setBusy(false)
    if (result.data) {
      rememberLogin(result.data.user.id, secrets)
      await markDerived(result.data.user.id)
    }
    if (result.error)
      return setMessage(
        '現在は初回登録できません。登録機能を一時的に有効にする必要があります。',
      )
    await navigate({ to: '/settings/security' })
  }
  return (
    <AuthCard
      eyebrow="初回セットアップ"
      title="アカウントを作成"
      description="この画面は最初の一度だけ使います。登録後、Passkey を追加できます。"
    >
      <form className="space-y-4" onSubmit={submit}>
        <label className="block space-y-1.5 text-sm font-medium">
          表示名
          <input
            className={inputClassName}
            value={name}
            onChange={(e) => setName(e.target.value)}
            autoComplete="name"
            required
          />
        </label>
        <label className="block space-y-1.5 text-sm font-medium">
          メールアドレス
          <input
            className={inputClassName}
            value="home@shizuku86.com"
            disabled
          />
        </label>
        <label className="block space-y-1.5 text-sm font-medium">
          パスワード
          <input
            className={inputClassName}
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="new-password"
            minLength={12}
            required
          />
          <span className="block text-xs font-normal text-muted-foreground">
            12文字以上。Passkey が使えない場合の予備になります。
          </span>
        </label>
        <label className="block space-y-1.5 text-sm font-medium">
          パスワード（確認）
          <input
            className={inputClassName}
            type="password"
            value={confirmation}
            onChange={(e) => setConfirmation(e.target.value)}
            autoComplete="new-password"
            minLength={12}
            required
          />
        </label>
        {message && (
          <p className="text-sm text-red-600" role="alert">
            {message}
          </p>
        )}
        <Button className="w-full" type="submit" disabled={busy}>
          アカウントを作成
        </Button>
      </form>
      <p className="mt-6 text-center text-xs text-muted-foreground">
        <Link className="underline underline-offset-4" to="/login">
          ログインへ戻る
        </Link>
      </p>
    </AuthCard>
  )
}
