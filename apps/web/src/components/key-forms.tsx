import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { Check, Copy } from 'lucide-react'
import { inputClassName } from '#/components/auth-card'
import { Button } from '#/components/ui/button'
import { authClient } from '#/lib/auth-client'
import { SameAsMaster, useKeyring } from '#/lib/keyring'
import type { PendingSecret } from '#/lib/keyring'
import { loginFor } from '#/lib/login-secrets'

// The forms behind the encryption (docs/e2ee-design.md stage 2). The user
// never handles keys: the login password opens them (2.5), and these forms
// ask for it only when this tab did not just sign in with it (a passkey
// login on a new device). The words stay plain: no "keys" on screen.

export function messageOf(cause: unknown) {
  return cause instanceof Error && cause.name !== 'TypeError'
    ? cause.message
    : '処理できませんでした。通信を確かめて、もう一度お試しください。'
}

/**
 * Makes a new key for a forgotten password, shows it once with a copy
 * button, and saves it when the user says it is kept.
 */
export function RecoveryKeySection() {
  const keyring = useKeyring()
  const [pending, setPending] = useState<PendingSecret>()
  const [copied, setCopied] = useState(false)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<string>()
  async function run(action: () => Promise<void>) {
    setBusy(true)
    setMessage(undefined)
    try {
      await action()
    } catch (cause) {
      setMessage(messageOf(cause))
    }
    setBusy(false)
  }
  return (
    <section className="mt-4 rounded-2xl border p-6">
      <h2 className="font-semibold">パスワードを忘れたときのキー</h2>
      <p className="mt-1 text-sm leading-6 text-muted-foreground">
        パスワードを忘れても、このキーがあれば記録を取り戻せます。どちらもなくすと、運営者にも戻せません。
      </p>
      {pending ? (
        <>
          <div className="mt-4 flex items-center gap-2">
            <p
              data-testid="recovery-key"
              className="min-w-0 flex-1 rounded-lg bg-muted px-3 py-2 font-mono tracking-wider break-all select-all"
            >
              {pending.recoveryKey}
            </p>
            <Button
              variant="outline"
              onClick={() => {
                void navigator.clipboard
                  .writeText(pending.recoveryKey)
                  .then(() => {
                    setCopied(true)
                  })
              }}
            >
              {copied ? <Check /> : <Copy />}
              {copied ? 'コピーしました' : 'コピー'}
            </Button>
          </div>
          <Button
            className="mt-4"
            disabled={busy}
            onClick={() =>
              void run(async () => {
                await pending.commit()
                setPending(undefined)
                setMessage('保存しました。前に作ったキーは使えなくなりました。')
              })
            }
          >
            {busy ? '保存中…' : '控えました'}
          </Button>
        </>
      ) : (
        <Button
          className="mt-4"
          variant="outline"
          disabled={busy}
          onClick={() =>
            void run(async () => {
              setCopied(false)
              setPending(await keyring.prepareNewRecoveryKey())
            })
          }
        >
          キーを作る
        </Button>
      )}
      {message && (
        <p role="status" className="mt-4 text-sm">
          {message}
        </p>
      )}
    </section>
  )
}

/**
 * Whether this device keeps the opened keys between visits (on by
 * default). Worded as asking for the password or not: that is what the
 * user sees of it.
 */
function DeviceSection() {
  const keyring = useKeyring()
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<string>()
  async function run(hold: boolean, done: string) {
    setBusy(true)
    setMessage(undefined)
    try {
      await keyring.setHolding(hold)
      setMessage(done)
    } catch (cause) {
      setMessage(messageOf(cause))
    }
    setBusy(false)
  }
  return (
    <section className="mt-4 rounded-2xl border p-6">
      <h2 className="font-semibold">この端末</h2>
      <p className="mt-1 text-sm leading-6 text-muted-foreground">
        共用の端末では「毎回聞く」にしてください。ログアウトすると、この端末からは消えます。
      </p>
      <p className="mt-3 text-sm" data-testid="holding-state">
        {keyring.holding
          ? '次からはパスワードを聞きません。'
          : '開くたびにパスワードを聞きます。'}
      </p>
      <div className="mt-4 flex flex-wrap gap-2">
        <Button
          variant="outline"
          disabled={busy || keyring.holding || keyring.status !== 'unlocked'}
          onClick={() => void run(true, '次からはパスワードを聞きません。')}
        >
          聞かない
        </Button>
        <Button
          variant="outline"
          disabled={busy}
          onClick={() => void run(false, '開くたびにパスワードを聞きます。')}
        >
          毎回聞く
        </Button>
      </div>
      {message && (
        <p role="status" className="mt-4 text-sm">
          {message}
        </p>
      )}
    </section>
  )
}

/** The settings behind the encryption, in plain words. */
export function EncryptionSettings() {
  const keyring = useKeyring()
  // A refresh (after saving a new key, say) passes through 'loading':
  // keep showing what was there, so its message stays.
  const last = useRef(keyring.status)
  if (keyring.status !== 'loading') last.current = keyring.status
  const status = keyring.status === 'loading' ? last.current : keyring.status
  if (status === 'loading' || status === 'signed-out') return null
  if (status === 'error')
    return (
      <section className="mt-4 rounded-2xl border p-6">
        <p role="alert" className="text-sm text-destructive">
          {keyring.error}
        </p>
        <Button className="mt-4" onClick={() => void keyring.refresh()}>
          もう一度確認する
        </Button>
      </section>
    )
  if (status === 'not-set-up') return <KeySetup />
  return (
    <>
      {status === 'locked' ? <KeyUnlock /> : <RecoveryKeySection />}
      <DeviceSection />
    </>
  )
}

function LoginPasswordField({
  value,
  onChange,
  label = 'パスワード',
}: {
  value: string
  onChange: (value: string) => void
  label?: string
}) {
  return (
    <label className="block space-y-1.5 text-sm font-medium">
      {label}
      <input
        className={inputClassName}
        type="password"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        autoComplete="current-password"
        required
      />
    </label>
  )
}

function Alert({ message }: { message?: string }) {
  return message ? (
    <p role="alert" className="text-sm text-destructive">
      {message}
    </p>
  ) : null
}

/**
 * Creates the keys. Right after a password login (or sign-up) in this tab
 * nothing is asked; otherwise the login password, once.
 */
export function KeySetup() {
  const keyring = useKeyring()
  const userId = keyring.authUserId
  const known = userId ? loginFor(userId) !== undefined : false
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(known)
  const [message, setMessage] = useState<string>()
  const started = useRef(false)
  const setup = async (value?: string) => {
    // Checking a typed password remembers it, which makes the login
    // known: the effect below must not create the keys a second time.
    started.current = true
    setBusy(true)
    setMessage(undefined)
    try {
      // The recovery key is made later, in the settings, if wanted.
      await (await keyring.prepareSetup(value)).commit()
    } catch (cause) {
      setMessage(messageOf(cause))
      setBusy(false)
    }
  }
  const setupRef = useRef(setup)
  setupRef.current = setup
  useEffect(() => {
    if (!known || started.current) return
    started.current = true
    void setupRef.current()
  }, [known])
  if (known && busy)
    return (
      <p className="mt-8 text-sm text-muted-foreground" role="status">
        準備しています…
      </p>
    )
  return (
    <section className="mt-8 rounded-2xl border p-6">
      <h2 className="font-semibold">パスワードを入力してください</h2>
      <form
        className="mt-4 space-y-4"
        onSubmit={(event: FormEvent<HTMLFormElement>) => {
          event.preventDefault()
          void setup(password)
        }}
      >
        <LoginPasswordField value={password} onChange={setPassword} />
        <Alert message={message} />
        <Button type="submit" disabled={busy}>
          {busy ? '確認しています…' : '続ける'}
        </Button>
      </form>
    </section>
  )
}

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
      setMessage(messageOf(cause))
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
          ? 'この端末で初めて使うときだけ必要です。以前「マスターパスワード」を決めていた場合は、そちらを入力してください。'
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
        <Alert message={message} />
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

/**
 * Shown once after the keys opened with an older master password: from
 * then on the login password opens them, and the master password is gone.
 */
export function LoginLinkPrompt() {
  const keyring = useKeyring()
  const session = authClient.useSession()
  const [password, setPassword] = useState('')
  const [sameAsMaster, setSameAsMaster] = useState(false)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<string>()
  if (!keyring.needsLoginLink || keyring.status !== 'unlocked' || !session.data)
    return null
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusy(true)
    setMessage(undefined)
    try {
      await keyring.confirmLink(password, sameAsMaster)
    } catch (cause) {
      if (cause instanceof SameAsMaster) setSameAsMaster(true)
      setMessage(messageOf(cause))
      setBusy(false)
    }
  }
  return (
    <section className="mx-auto mt-6 max-w-2xl rounded-2xl border border-amber-500/40 bg-amber-500/10 p-6">
      <h2 className="font-semibold">ログインのパスワードを入力してください</h2>
      <p className="mt-2 text-sm">
        マスターパスワードは今後不要になります。最後に一度だけ、ログインのパスワード（マスターパスワードではありません）を入力してください。
      </p>
      <form className="mt-4 space-y-4" onSubmit={submit}>
        <LoginPasswordField
          value={password}
          onChange={(value) => {
            setPassword(value)
            setSameAsMaster(false)
          }}
          label="ログインのパスワード"
        />
        <Alert message={message} />
        <Button type="submit" disabled={busy}>
          {busy ? '確認しています…' : '続ける'}
        </Button>
      </form>
    </section>
  )
}
