import { Link } from '@tanstack/react-router'
import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { ShieldAlert, ShieldCheck } from 'lucide-react'
import { inputClassName } from '#/components/auth-card'
import { KeySetup, KeyUnlock, messageOf } from '#/components/key-forms'
import { PageLoading } from '#/components/loading'
import { Button } from '#/components/ui/button'
import { authClient } from '#/lib/auth-client'
import {
  ACCOUNT_INVITE,
  InviteError,
  InviterMismatch,
  answerInvite,
  claimLink,
  fetchInviter,
  redeemInvite,
} from '#/lib/invites'
import type { InviteKind } from '#/lib/invites'
import { loadCrypto, useKeyring } from '#/lib/keyring'
import { useSessionSettled } from '#/lib/session-check'
import { deriveLogin, rememberLogin } from '#/lib/login-secrets'

// Opening an invite (4.1) or a verification link (4.2). The fragment
// (`s` and `f`) is read once, kept in memory only, and removed from the
// address bar, history and anything that syncs it.

type Fragment = { secret: string; inviterFingerprint: string }
// Read once per page load: the page may mount this component again (when
// the layout changes after the sign-in check), after the fragment is gone.
const captured = new Map<string, Promise<Fragment | null>>()

function useFragment(id: string) {
  const [fragment, setFragment] = useState<Fragment | null>()
  useEffect(() => {
    let reading = captured.get(id)
    if (!reading) {
      const hash = window.location.hash
      window.history.replaceState(
        window.history.state,
        '',
        window.location.pathname + window.location.search,
      )
      reading = loadCrypto().then(({ e2ee, sodium }) => {
        try {
          return e2ee.parseInviteFragment(sodium, hash)
        } catch {
          return null
        }
      })
      captured.set(id, reading)
    }
    let cancelled = false
    void reading.then((parsed) => {
      if (!cancelled) setFragment(parsed)
    })
    return () => {
      cancelled = true
    }
  }, [id])
  return fragment
}

export function InviteFlow({ id, kind }: { id: string; kind: InviteKind }) {
  const fragment = useFragment(id)
  const session = authClient.useSession()
  const settled = useSessionSettled(session)
  const title = kind === ACCOUNT_INVITE ? '招待' : '相手の確認'
  if (fragment === undefined || !settled) return <PageLoading label="確認中…" />
  return (
    <main className="mx-auto max-w-xl px-6 py-12">
      <p className="text-sm text-muted-foreground">{title}</p>
      <h1 className="mt-1 text-3xl font-semibold tracking-tight">
        {kind === ACCOUNT_INVITE ? 'shizuku86 home への招待' : '確認リンク'}
      </h1>
      {fragment === null ? (
        <p role="alert" className="mt-6 text-sm text-destructive">
          リンクが途中までしかありません。受け取った URL
          を、最後まで省略せずに開いてください。
        </p>
      ) : !session.data ? (
        kind === ACCOUNT_INVITE ? (
          <Redeem id={id} onDone={() => void session.refetch()} />
        ) : (
          <section className="mt-8 rounded-2xl border p-6 text-sm">
            <p>
              確認リンクは、登録済みのアカウントで使います。ログインしてから、受け取ったリンクをもう一度開いてください。
            </p>
            <Button className="mt-4" asChild>
              <Link to="/login">ログインへ</Link>
            </Button>
          </section>
        )
      ) : (
        <Continue id={id} kind={kind} fragment={fragment} />
      )}
    </main>
  )
}

function Redeem({ id, onDone }: { id: string; onDone: () => void }) {
  const [code, setCode] = useState('')
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<string>()
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusy(true)
    setMessage(undefined)
    try {
      // The password itself is not sent (login-secrets.ts): the derived
      // value becomes the login password, the other opens the keys.
      const secrets = await deriveLogin(email, password)
      const { userId } = await redeemInvite(id, {
        code,
        name,
        email,
        password: secrets.auth,
      })
      rememberLogin(userId, secrets)
      onDone()
    } catch (cause) {
      setMessage(
        cause instanceof InviteError && cause.status === 409
          ? 'アカウントを作れませんでした。このメールアドレスはすでに使われている可能性があります。'
          : cause instanceof InviteError && cause.status === 403
            ? '本人確認コードが違います。失敗が5回になると、この招待は使えなくなります。'
            : messageOf(cause),
      )
      setBusy(false)
    }
  }
  return (
    <section className="mt-8 rounded-2xl border p-6">
      <h2 className="font-semibold">アカウントを作る</h2>
      <p className="mt-2 text-sm text-muted-foreground">
        招待した人から、このリンクとは別に受け取った 8
        桁の本人確認コードを入力してください。
      </p>
      <form className="mt-6 space-y-4" onSubmit={submit}>
        <label className="block space-y-1.5 text-sm font-medium">
          本人確認コード
          <input
            className={`${inputClassName} font-mono`}
            value={code}
            onChange={(e) => setCode(e.target.value)}
            inputMode="numeric"
            autoComplete="one-time-code"
            required
          />
        </label>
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
          ログインのパスワード（12文字以上）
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
        <Button type="submit" disabled={busy}>
          {busy ? '作成中…' : 'アカウントを作る'}
        </Button>
      </form>
    </section>
  )
}

type Done = { name: string; safetyNumber: string }

function Continue({
  id,
  kind,
  fragment,
}: {
  id: string
  kind: InviteKind
  fragment: Fragment
}) {
  const keyring = useKeyring()
  // Whether this signed-in user has used the invite (checked once).
  const [usable, setUsable] = useState<boolean>()
  const [done, setDone] = useState<Done>()
  const [mismatch, setMismatch] = useState<string>()
  const [message, setMessage] = useState<string>()
  const answering = useRef(false)

  useEffect(() => {
    let cancelled = false
    fetchInviter(id).then(
      () => !cancelled && setUsable(true),
      (cause) => {
        if (cancelled) return
        if (cause instanceof InviteError && cause.status === 410)
          return setUsable(false)
        setMessage(messageOf(cause))
      },
    )
    return () => {
      cancelled = true
    }
  }, [id])

  useEffect(() => {
    if (!usable || keyring.status !== 'unlocked' || answering.current) return
    if (!keyring.account || !keyring.authUserId) return
    answering.current = true
    const account = keyring.account
    answerInvite({
      id,
      fragment,
      user: keyring.authUserId,
      account,
      updateVault: keyring.updateVault,
    }).then(
      async ({ inviter, pinned }) => {
        const { e2ee, sodium } = await loadCrypto()
        setDone({
          name: inviter.name,
          safetyNumber: e2ee.safetyNumberOf(
            sodium,
            account.signingPublicKey,
            pinned.signingPublicKey,
          ),
        })
      },
      (cause) => {
        if (cause instanceof InviterMismatch)
          return setMismatch(cause.inviterName)
        answering.current = false
        setMessage(messageOf(cause))
      },
    )
  }, [usable, keyring, id, fragment])

  if (mismatch !== undefined)
    return (
      <section
        role="alert"
        className="mt-8 rounded-2xl border border-destructive/50 bg-destructive/10 p-6 text-sm"
      >
        <h2 className="flex items-center gap-2 font-semibold text-destructive">
          <ShieldAlert className="size-4" aria-hidden="true" />
          相手の鍵がリンクと一致しません
        </h2>
        <p className="mt-2">
          サーバーが返した「{mismatch}
          」さんの鍵は、リンクに書かれた鍵と違います。サーバーが改ざんされているか、リンクが別の人のものである可能性があります。
          <strong>この相手を確認済みにせず、何も送っていません。</strong>
          リンクをくれた人に、別の方法で連絡してください。
        </p>
      </section>
    )
  if (message)
    return (
      <p role="alert" className="mt-6 text-sm text-destructive">
        {message}
      </p>
    )
  if (usable === undefined) return <PageLoading label="確認中…" />
  if (!usable)
    return kind === ACCOUNT_INVITE ? (
      <p role="alert" className="mt-6 text-sm text-destructive">
        この招待は、ログイン中のアカウントでは使えません。招待で新しいアカウントを作るときは、ログアウトしてからリンクを開き直してください。
      </p>
    ) : (
      <Claim id={id} onDone={() => setUsable(true)} />
    )
  if (done)
    return (
      <section className="mt-8 rounded-2xl border p-6 text-sm">
        <h2 className="flex items-center gap-2 font-semibold">
          <ShieldCheck className="size-4" aria-hidden="true" />
          {done.name}さんを確認しました
        </h2>
        <p className="mt-2 text-muted-foreground">
          相手の鍵を、あなたの保管庫に記録しました。相手が次に開いたとき、相手の側でもあなたが確認されます。
        </p>
        <p className="mt-4">
          念のため、次の本人確認番号を、会って、または電話などで相手と読み合わせてください。同じであれば、リンクとコードが途中で盗まれていないことも確かめられます。
        </p>
        <p
          data-testid="safety-number"
          className="mt-3 rounded-xl bg-muted p-4 font-mono leading-relaxed tracking-wider"
        >
          {done.safetyNumber}
        </p>
        <Button className="mt-6" asChild>
          <Link to="/settings/contacts">確認した相手の一覧へ</Link>
        </Button>
      </section>
    )
  if (keyring.status === 'not-set-up')
    return (
      <>
        <p className="mt-6 text-sm">続けて、データを暗号化する準備をします。</p>
        <KeySetup />
      </>
    )
  if (keyring.status === 'locked') return <KeyUnlock />
  if (keyring.status === 'error')
    return (
      <p role="alert" className="mt-6 text-sm text-destructive">
        {keyring.error}
      </p>
    )
  return <PageLoading label="相手を確認しています…" />
}

function Claim({ id, onDone }: { id: string; onDone: () => void }) {
  const keyring = useKeyring()
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<string>()
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!keyring.authUserId) return
    setBusy(true)
    setMessage(undefined)
    try {
      await claimLink(id, keyring.authUserId, code)
      onDone()
    } catch (cause) {
      setMessage(
        cause instanceof InviteError && cause.status === 403
          ? '本人確認コードが違います。失敗が5回になると、このリンクは使えなくなります。'
          : messageOf(cause),
      )
      setBusy(false)
    }
  }
  return (
    <section className="mt-8 rounded-2xl border p-6">
      <p className="text-sm text-muted-foreground">
        リンクをくれた人から、別に受け取った 8
        桁の本人確認コードを入力してください。
      </p>
      <form className="mt-4 space-y-4" onSubmit={submit}>
        <label className="block space-y-1.5 text-sm font-medium">
          本人確認コード
          <input
            className={`${inputClassName} font-mono`}
            value={code}
            onChange={(e) => setCode(e.target.value)}
            inputMode="numeric"
            autoComplete="one-time-code"
            required
          />
        </label>
        {message && (
          <p role="alert" className="text-sm text-destructive">
            {message}
          </p>
        )}
        <Button type="submit" disabled={busy}>
          {busy ? '確認中…' : '確認する'}
        </Button>
      </form>
    </section>
  )
}
