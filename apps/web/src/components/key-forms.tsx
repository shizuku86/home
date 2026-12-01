import { useId, useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import { KeyRound, Lock, LockOpen } from 'lucide-react'
import { inputClassName } from '#/components/auth-card'
import { Button } from '#/components/ui/button'
import { useKeyring } from '#/lib/keyring'
import type { PendingSecret } from '#/lib/keyring'

// The forms to create and to open the account keys (docs/e2ee-design.md
// stage 2), shared by the keys page and the invite page.

export const MIN_LENGTH = 12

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
        マスターパスワードを忘れたときに、鍵を開ける唯一の手段です。紙に書くか、パスワード管理ツールに保存してください。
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
        マスターパスワードとリカバリーキーの<strong>両方</strong>
        を失うと、暗号化したデータは誰にも（運営者にも）復元できません。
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

export function NewPasswordFields({
  password,
  confirmation,
  onPassword,
  onConfirmation,
  label,
}: {
  password: string
  confirmation: string
  onPassword: (value: string) => void
  onConfirmation: (value: string) => void
  label: string
}) {
  const hintId = useId()
  return (
    <>
      <div className="space-y-1.5">
        <label className="block space-y-1.5 text-sm font-medium">
          {label}
          <input
            className={inputClassName}
            type="password"
            value={password}
            onChange={(e) => onPassword(e.target.value)}
            autoComplete="new-password"
            minLength={MIN_LENGTH}
            aria-describedby={hintId}
            required
          />
        </label>
        <p id={hintId} className="text-xs text-muted-foreground">
          {MIN_LENGTH}
          文字以上。ログインのパスワードとは別のものにしてください。このパスワードはサーバーへ送られません。
        </p>
      </div>
      <label className="block space-y-1.5 text-sm font-medium">
        {label}（確認）
        <input
          className={inputClassName}
          type="password"
          value={confirmation}
          onChange={(e) => onConfirmation(e.target.value)}
          autoComplete="new-password"
          required
        />
      </label>
    </>
  )
}

export function passwordProblem(password: string, confirmation: string) {
  if (password.length < MIN_LENGTH)
    return `${MIN_LENGTH}文字以上にしてください。`
  if (password !== confirmation) return '確認用の入力が一致しません。'
  return undefined
}

export function KeySetup() {
  const keyring = useKeyring()
  const [password, setPassword] = useState('')
  const [confirmation, setConfirmation] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<string>()
  const [pending, setPending] = useState<PendingSecret>()
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const problem = passwordProblem(password, confirmation)
    if (problem) return setMessage(problem)
    setBusy(true)
    setMessage(undefined)
    try {
      setPending(await keyring.prepareSetup(password))
    } catch (cause) {
      setMessage(messageOf(cause))
    }
    setBusy(false)
  }
  if (pending)
    return (
      <RecoveryKeyCheck
        pending={pending}
        onDone={() => setPending(undefined)}
        doneLabel="保存して鍵を作る"
      />
    )
  return (
    <section className="mt-8 rounded-2xl border p-6">
      <h2 className="font-semibold">鍵を作る</h2>
      <p className="mt-2 text-sm text-muted-foreground">
        データを暗号化する鍵を、このブラウザの中で作ります。鍵は
        <strong className="text-foreground">マスターパスワード</strong>
        で守られ、サーバーには暗号化した形でだけ保存されます。
      </p>
      <form className="mt-6 space-y-4" onSubmit={submit}>
        <NewPasswordFields
          label="マスターパスワード"
          password={password}
          confirmation={confirmation}
          onPassword={setPassword}
          onConfirmation={setConfirmation}
        />
        {message && (
          <p role="alert" className="text-sm text-destructive">
            {message}
          </p>
        )}
        <Button type="submit" disabled={busy}>
          <KeyRound />
          {busy ? '鍵を作成中…' : '鍵を作る'}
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
  const [newPassword, setNewPassword] = useState('')
  const [confirmation, setConfirmation] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<string>()
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (mode === 'recovery') {
      const problem = passwordProblem(newPassword, confirmation)
      if (problem) return setMessage(problem)
    }
    setBusy(true)
    setMessage(undefined)
    try {
      if (mode === 'password') await keyring.unlock(password)
      else await keyring.recover(recoveryKey, newPassword)
    } catch (cause) {
      setMessage(messageOf(cause))
      setBusy(false)
    }
  }
  return (
    <section className="mt-8 rounded-2xl border p-6">
      <h2 className="flex items-center gap-2 font-semibold">
        <Lock className="size-4" aria-hidden="true" />
        鍵は閉じています
      </h2>
      <form className="mt-6 space-y-4" onSubmit={submit}>
        {mode === 'password' ? (
          <label className="block space-y-1.5 text-sm font-medium">
            マスターパスワード
            <input
              className={inputClassName}
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="current-password"
              required
            />
          </label>
        ) : (
          <>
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
            <NewPasswordFields
              label="新しいマスターパスワード"
              password={newPassword}
              confirmation={confirmation}
              onPassword={setNewPassword}
              onConfirmation={setConfirmation}
            />
          </>
        )}
        {message && (
          <p role="alert" className="text-sm text-destructive">
            {message}
          </p>
        )}
        <div className="flex flex-wrap gap-2">
          <Button type="submit" disabled={busy}>
            <LockOpen />
            {busy ? '開いています…' : '鍵を開く'}
          </Button>
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              setMode(mode === 'password' ? 'recovery' : 'password')
              setMessage(undefined)
            }}
          >
            {mode === 'password'
              ? 'マスターパスワードを忘れた'
              : 'マスターパスワードで開く'}
          </Button>
        </div>
      </form>
    </section>
  )
}
