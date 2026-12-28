import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { useState } from 'react'
import type { FormEvent } from 'react'
import { KeyRound } from 'lucide-react'
import { AuthCard, inputClassName } from '#/components/auth-card'
import { Button } from '#/components/ui/button'
import { errorText } from '#/lib/error-text'
import { pageAfterLogin } from '#/lib/login/next-page'
import { signInWithPasskey } from '#/lib/login/passkey-login'
import { signInWithPassword } from '#/lib/login/password-login'

import { textOf } from '#/lib/text/text'
import loginText from '#/text/login.gen'

const say = textOf(loginText)
export const Route = createFileRoute('/login')({ component: Login })

function Login() {
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<string>()

  /** Home, or back to the page that asked to sign in first. */
  async function enter() {
    const next = pageAfterLogin(window.location.search)
    if (next) window.location.assign(next)
    else await navigate({ to: '/' })
  }

  async function passwordLogin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusy(true)
    setMessage(undefined)
    try {
      // The password itself is not sent: see login-secrets.ts.
      await signInWithPassword(email, password)
    } catch (cause) {
      setBusy(false)
      return setMessage(errorText(cause, say('login.error-text')))
    }
    setBusy(false)
    await enter()
  }
  async function passkeyLogin() {
    setBusy(true)
    setMessage(undefined)
    // Also asks the passkey for what opens the keys (login-secrets.ts).
    const result = await signInWithPasskey()
    setBusy(false)
    if (result.error) return setMessage(say('login.set-message'))
    await enter()
  }

  return (
    <AuthCard
      eyebrow="shizuku86 home"
      title={say('login.button-3')}
      description={say('login.description')}
    >
      <Button
        className="w-full"
        variant="outline"
        onClick={passkeyLogin}
        disabled={busy}
      >
        <KeyRound />
        {say('login.button')}
      </Button>
      <div className="my-5 flex items-center gap-3 text-xs text-muted-foreground">
        <span className="h-px flex-1 bg-border" />
        {say('login.div')}
        <span className="h-px flex-1 bg-border" />
      </div>
      <form className="space-y-4" onSubmit={passwordLogin}>
        <label className="block space-y-1.5 text-sm font-medium">
          {say('login.label')}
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
          {say('login.label-2')}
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
          {busy ? say('login.button-2') : say('login.button-3')}
        </Button>
      </form>
    </AuthCard>
  )
}
