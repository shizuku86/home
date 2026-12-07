import { useState } from 'react'
import type { FormEvent } from 'react'
import { inputClassName } from '#/components/auth-card'
import { Button } from '#/components/ui/button'
import { errorText } from '#/lib/error-text'
import { useKeyring } from '#/lib/keys/keyring-context'
import { FormAlert } from './form-alert'
import { LoginPasswordField } from './login-password-field'

// The forms behind the encryption (docs/e2ee-design.md stage 2). The user
// never handles keys: the login password opens them (2.5), and these forms
// ask for it only when this tab did not just sign in with it (a passkey
// login on a new device). The words stay plain: no "keys" on screen.

/** Asks for the login password, or the key kept for a forgotten one. */
export function KeyUnlock() {
  const keyring = useKeyring()
  const [mode, setMode] = useState<'password' | 'recovery'>('password')
  const [password, setPassword] = useState('')
  const [recoveryKey, setRecoveryKey] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<string>()
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusy(true)
    setMessage(undefined)
    try {
      if (mode === 'password') await keyring.unlock(password)
      else await keyring.recover(recoveryKey, password)
    } catch (cause) {
      setMessage(errorText(cause))
      setBusy(false)
    }
  }
  return (
    <section className="mt-8 rounded-2xl border p-6">
      <h2 className="font-semibold">
        {mode === 'password'
          ? 'パスワードを入力してください'
          : 'パスワードを忘れたとき'}
      </h2>
      <p className="mt-2 text-sm text-muted-foreground">
        {mode === 'password'
          ? 'この端末で初めて使うときだけ必要です。'
          : '控えておいたキーと、いまのパスワードを入力してください。'}
      </p>
      <form className="mt-6 space-y-4" onSubmit={submit}>
        {mode === 'recovery' && (
          <label className="block space-y-1.5 text-sm font-medium">
            パスワードを忘れたときのキー
            <input
              className={`${inputClassName} font-mono`}
              value={recoveryKey}
              onChange={(e) => setRecoveryKey(e.target.value)}
              autoComplete="off"
              required
            />
          </label>
        )}
        <LoginPasswordField
          value={password}
          onChange={setPassword}
          label={mode === 'password' ? 'パスワード' : 'いまのパスワード'}
        />
        <FormAlert message={message} />
        <div className="flex flex-wrap gap-2">
          <Button type="submit" disabled={busy}>
            {busy ? '確認しています…' : '続ける'}
          </Button>
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              setMode(mode === 'password' ? 'recovery' : 'password')
              setMessage(undefined)
            }}
          >
            {mode === 'password' ? 'パスワードを忘れた' : 'パスワードで続ける'}
          </Button>
        </div>
      </form>
    </section>
  )
}
