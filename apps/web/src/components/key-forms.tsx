import { useEffect, useMemo, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { KeyRound, Lock, LockOpen } from 'lucide-react'
import { inputClassName } from '#/components/auth-card'
import { Button } from '#/components/ui/button'
import { authClient } from '#/lib/auth-client'
import { SameAsMaster, useKeyring } from '#/lib/keyring'
import type { PendingSecret } from '#/lib/keyring'
import { loginFor } from '#/lib/login-secrets'

// The forms to create and to open the account keys (docs/e2ee-design.md
// stage 2), shared by the keys page and the invite page. The keys open
// with the login password (2.5); these forms ask for it only when this
// tab did not just sign in with it (a passkey login on a new device).

export function messageOf(cause: unknown) {
  return cause instanceof Error && cause.name !== 'TypeError'
    ? cause.message
    : '処理できませんでした。通信を確かめて、もう一度お試しください。'
}

/** Shows the recovery key once and asks for one group of it before saving. */
export function RecoveryKeyCheck({
  pending,
  onDone,
  doneLabel,
}: {
  pending: PendingSecret
  onDone: () => void
  doneLabel: string
}) {
  const groups = pending.recoveryKey.split('-')
  const index = useMemo(
    () => Math.floor(Math.random() * groups.length),
    [groups.length],
  )
  const [answer, setAnswer] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<string>()
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (answer.trim().toUpperCase() !== groups[index])
      return setMessage('入力した文字が違います。控えを確かめてください。')
    setBusy(true)
    setMessage(undefined)
    try {
      await pending.commit()
      onDone()
    } catch (cause) {
      setMessage(messageOf(cause))
      setBusy(false)
    }
  }
  return (
    <section className="mt-8 rounded-2xl border p-6">
      <h2 className="font-semibold">リカバリーキー</h2>
      <p className="mt-2 text-sm text-muted-foreground">
        ログインのパスワードを忘れたときに、暗号化したデータを開ける唯一の手段です。紙に書くか、パスワード管理ツールに保存してください。
        <strong className="text-foreground">
          この画面を閉じると、二度と表示できません。
        </strong>
      </p>
      <p
        data-testid="recovery-key"
        className="mt-4 rounded-xl bg-muted p-4 font-mono text-lg leading-relaxed tracking-wider break-all select-all"
      >
        {pending.recoveryKey}
      </p>
      <p className="mt-4 text-sm">
        ログインのパスワードとリカバリーキーの<strong>両方</strong>
        を失うと、暗号化したデータは誰にも（運営者にも）復元できません。パスワードを再設定してもらっても、データは戻りません。
      </p>
      <form className="mt-6 space-y-3" onSubmit={submit}>
        <label className="block space-y-1.5 text-sm font-medium">
          控えを確かめるため、{index + 1}番目の4文字を入力してください
          <input
            className={`${inputClassName} font-mono uppercase`}
            value={answer}
            onChange={(e) => setAnswer(e.target.value)}
            autoComplete="off"
            maxLength={4}
            required
          />
        </label>
        {message && (
          <p role="alert" className="text-sm text-destructive">
            {message}
          </p>
        )}
        <Button type="submit" disabled={busy}>
          {busy ? '保存中…' : doneLabel}
        </Button>
      </form>
    </section>
  )
}

function LoginPasswordField({
  value,
  onChange,
  label = 'ログインのパスワード',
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

export function KeySetup() {
  const keyring = useKeyring()
  const userId = keyring.authUserId
  // Signed in with the password in this tab: nothing to ask.
  const known = userId ? loginFor(userId) !== undefined : false
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(known)
  const [message, setMessage] = useState<string>()
  const [pending, setPending] = useState<PendingSecret>()
  const started = useRef(false)
  const prepare = async (value?: string) => {
    setBusy(true)
    setMessage(undefined)
    try {
      setPending(await keyring.prepareSetup(value))
    } catch (cause) {
      setMessage(messageOf(cause))
    }
    setBusy(false)
  }
  const prepareRef = useRef(prepare)
  prepareRef.current = prepare
  useEffect(() => {
    if (!known || started.current) return
    started.current = true
    void prepareRef.current()
  }, [known])
  if (pending)
    return (
      <RecoveryKeyCheck
        pending={pending}
        onDone={() => setPending(undefined)}
        doneLabel="保存して始める"
      />
    )
  if (known && busy)
    return (
      <p className="mt-8 text-sm text-muted-foreground" role="status">
        暗号化の準備をしています…
      </p>
    )
  return (
    <section className="mt-8 rounded-2xl border p-6">
      <h2 className="font-semibold">暗号化を始める</h2>
      <p className="mt-2 text-sm text-muted-foreground">
        データを暗号化する鍵を、このブラウザの中で作ります。鍵はログインのパスワードで守られ、サーバーには暗号化した形でだけ保存されます（サーバーにも、運営者にも読めません）。
      </p>
      <form
        className="mt-6 space-y-4"
        onSubmit={(event: FormEvent<HTMLFormElement>) => {
          event.preventDefault()
          void prepare(password)
        }}
      >
        <LoginPasswordField value={password} onChange={setPassword} />
        <Alert message={message} />
        <Button type="submit" disabled={busy}>
          <KeyRound />
          {busy ? '準備中…' : '始める'}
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
      <h2 className="flex items-center gap-2 font-semibold">
        <Lock className="size-4" aria-hidden="true" />
        パスワードの確認
      </h2>
      <p className="mt-2 text-sm text-muted-foreground">
        {mode === 'password'
          ? 'データはあなたのパスワードで暗号化されていて、サーバーにも読めません。この端末で開くため、ログインのパスワードを入力してください（次からは不要です）。以前に別の「マスターパスワード」を決めていた場合は、一度だけそちらを入力してください。'
          : 'パスワードを忘れて再設定した場合は、アカウントを作ったときに控えたリカバリーキーと、いまのログインのパスワードを入力してください。'}
      </p>
      <form className="mt-6 space-y-4" onSubmit={submit}>
        {mode === 'recovery' && (
          <label className="block space-y-1.5 text-sm font-medium">
            リカバリーキー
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
          label={
            mode === 'password' ? 'パスワード' : 'いまのログインのパスワード'
          }
        />
        <Alert message={message} />
        <div className="flex flex-wrap gap-2">
          <Button type="submit" disabled={busy}>
            <LockOpen />
            {busy ? '確認しています…' : '開く'}
          </Button>
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              setMode(mode === 'password' ? 'recovery' : 'password')
              setMessage(undefined)
            }}
          >
            {mode === 'password' ? 'パスワードを忘れた' : 'パスワードで開く'}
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
      <h2 className="font-semibold">マスターパスワードを廃止します</h2>
      <p className="mt-2 text-sm">
        これからはログインのパスワードだけで使えるようにします。一度だけ、ログインのパスワード（マスターパスワードではありません）を入力してください。
      </p>
      <form className="mt-4 space-y-4" onSubmit={submit}>
        <LoginPasswordField
          value={password}
          onChange={(value) => {
            setPassword(value)
            setSameAsMaster(false)
          }}
        />
        <Alert message={message} />
        <Button type="submit" disabled={busy}>
          {busy ? '確認しています…' : '切り替える'}
        </Button>
      </form>
    </section>
  )
}
