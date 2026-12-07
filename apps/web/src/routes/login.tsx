import { createFileRoute, Link, useNavigate } from '@tanstack/react-router'
import { useState } from 'react'
import type { FormEvent } from 'react'
import { KeyRound } from 'lucide-react'
import { AuthCard, inputClassName } from '#/components/auth-card'
import { Button } from '#/components/ui/button'
import { errorText } from '#/lib/error-text'
import { signInWithPasskey, signInWithPassword } from '#/lib/login-secrets'

export const Route = createFileRoute('/login')({ component: Login })

function Login() {
  const navigate = useNavigate()
  const [email, setEmail] = useState('home@shizuku86.com')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<string>()

  async function passwordLogin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusy(true)
    setMessage(undefined)
    try {
      // The password itself is not sent: see login-secrets.ts.
      await signInWithPassword(email, password)
    } catch (cause) {
      setBusy(false)
      return setMessage(
        errorText(
          cause,
          'ログインできませんでした。通信を確かめて、もう一度お試しください。',
        ),
      )
    }
    setBusy(false)
    await navigate({ to: '/' })
  }
  async function passkeyLogin() {
    setBusy(true)
    setMessage(undefined)
    // Also asks the passkey for what opens the keys (login-secrets.ts).
    const result = await signInWithPasskey()
    setBusy(false)
    if (result.error) return setMessage('Passkey でログインできませんでした。')
    await navigate({ to: '/' })
  }

  return (
    <AuthCard
      eyebrow="shizuku86 home"
      title="ログイン"
      description="自宅の蔵書や日用品を管理する、個人用のページです。"
    >
      <Button
        className="w-full"
        variant="outline"
        onClick={passkeyLogin}
        disabled={busy}
      >
        <KeyRound />
        Passkey でログイン
      </Button>
      <div className="my-5 flex items-center gap-3 text-xs text-muted-foreground">
        <span className="h-px flex-1 bg-border" />
        または
        <span className="h-px flex-1 bg-border" />
      </div>
      <form className="space-y-4" onSubmit={passwordLogin}>
        <label className="block space-y-1.5 text-sm font-medium">
          メールアドレス
          <input
            className={inputClassName}
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            autoComplete="username webauthn"
            required
          />
        </label>
        <label className="block space-y-1.5 text-sm font-medium">
          パスワード
          <input
            className={inputClassName}
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="current-password"
            required
          />
        </label>
        {message && (
          <p className="text-sm text-red-600" role="alert">
            {message}
          </p>
        )}
        <Button className="w-full" type="submit" disabled={busy}>
          {busy ? '確認しています…' : 'ログイン'}
        </Button>
      </form>
      <p className="mt-6 text-center text-xs text-muted-foreground">
        初回のみ{' '}
        <Link className="underline underline-offset-4" to="/setup">
          アカウントを作成
        </Link>
      </p>
    </AuthCard>
  )
}
