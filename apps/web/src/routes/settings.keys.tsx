import { createFileRoute, Link } from '@tanstack/react-router'
import { useState } from 'react'
import { Lock, LockOpen } from 'lucide-react'
import { BackLink } from '#/components/back-link'
import {
  KeySetup,
  KeyUnlock,
  RecoveryKeyCheck,
  messageOf,
} from '#/components/key-forms'
import { PageLoading } from '#/components/loading'
import { Button } from '#/components/ui/button'
import { useKeyring } from '#/lib/keyring'
import type { PendingSecret } from '#/lib/keyring'

export const Route = createFileRoute('/settings/keys')({ component: Keys })

function Keys() {
  const keyring = useKeyring()
  if (keyring.status === 'loading') return <PageLoading label="確認中…" />
  if (keyring.status === 'signed-out')
    return (
      <main className="mx-auto max-w-xl px-6 py-16">
        <h1 className="text-2xl font-semibold">ログインが必要です</h1>
        <Button className="mt-6" asChild>
          <Link to="/login">ログインへ</Link>
        </Button>
      </main>
    )
  return (
    <main className="mx-auto max-w-2xl px-6 py-12">
      <BackLink to="/">ホームへ戻る</BackLink>
      <p className="text-sm text-muted-foreground">設定</p>
      <h1 className="mt-1 text-3xl font-semibold tracking-tight">暗号化</h1>
      <p className="mt-3 text-sm text-muted-foreground">
        蔵書などのデータは、ログインのパスワードから作る鍵でこのブラウザの中で暗号化してから保存します。サーバーや運営者には読めません。
      </p>
      {keyring.status === 'error' && (
        <section className="mt-8 rounded-2xl border p-6">
          <p role="alert" className="text-sm text-destructive">
            {keyring.error}
          </p>
          <Button className="mt-4" onClick={() => void keyring.refresh()}>
            もう一度確認する
          </Button>
        </section>
      )}
      {keyring.status === 'not-set-up' && <KeySetup />}
      {keyring.status === 'locked' && <KeyUnlock />}
      {keyring.status === 'unlocked' && <Unlocked />}
    </main>
  )
}

function Unlocked() {
  const keyring = useKeyring()
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<string>()
  const [pending, setPending] = useState<PendingSecret>()
  async function run(action: () => Promise<void>, done: string) {
    setBusy(true)
    setMessage(undefined)
    try {
      await action()
      setMessage(done)
    } catch (cause) {
      setMessage(messageOf(cause))
    }
    setBusy(false)
  }
  if (pending)
    return (
      <RecoveryKeyCheck
        pending={pending}
        onDone={() => {
          setPending(undefined)
          setMessage(
            '新しいリカバリーキーを保存しました。古いキーでは開けなくなります。',
          )
        }}
        doneLabel="新しいキーを保存する"
      />
    )
  return (
    <>
      <section className="mt-8 rounded-2xl border p-6">
        <div className="flex items-start justify-between gap-4">
          <h2 className="flex items-center gap-2 font-semibold">
            <LockOpen className="size-4" aria-hidden="true" />
            この端末で開いています
          </h2>
          <Button variant="outline" onClick={keyring.lock}>
            <Lock />
            閉じる
          </Button>
        </div>
        <p className="mt-2 text-sm text-muted-foreground">
          ログアウトすると、この端末から鍵を消します。
        </p>
        <dl className="mt-4 space-y-2 text-sm">
          <div>
            <dt className="text-muted-foreground">鍵の指紋</dt>
            <dd data-testid="key-fingerprint" className="font-mono break-all">
              {keyring.fingerprint}
            </dd>
          </div>
        </dl>
        {message && (
          <p role="status" className="mt-4 text-sm">
            {message}
          </p>
        )}
      </section>

      <section className="mt-6 rounded-2xl border p-6">
        <h2 className="font-semibold">この端末で鍵を保持する</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          保持すると（最初から保持します）、この端末ではページを開き直してもパスワードを聞きません。鍵はこのブラウザの中で、取り出せない鍵で暗号化して保存し、ログアウトすると消します。ただし、このページで動く悪意あるプログラムからは守れません。共用の端末では保持をやめてください。
        </p>
        <p className="mt-3 text-sm" data-testid="holding-state">
          {keyring.holding
            ? 'この端末で保持しています。'
            : 'この端末では保持していません。'}
        </p>
        {/* One action per button: each keeps its place and meaning. */}
        <div className="mt-4 flex flex-wrap gap-2">
          <Button
            variant="outline"
            disabled={busy || keyring.holding}
            onClick={() =>
              void run(
                () => keyring.setHolding(true),
                'この端末で鍵を保持します。',
              )
            }
          >
            保持する
          </Button>
          <Button
            variant="outline"
            disabled={busy || !keyring.holding}
            onClick={() =>
              void run(
                () => keyring.setHolding(false),
                'この端末での保持をやめました。',
              )
            }
          >
            保持をやめる
          </Button>
        </div>
      </section>

      <section className="mt-6 rounded-2xl border p-6">
        <h2 className="font-semibold">リカバリーキーを作り直す</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          リカバリーキーをなくしたときに使います。
        </p>
        <Button
          className="mt-4"
          variant="outline"
          disabled={busy}
          onClick={() =>
            void run(async () => {
              setPending(await keyring.prepareNewRecoveryKey())
            }, '')
          }
        >
          作り直す
        </Button>
      </section>

      <p className="mt-6 rounded-xl border p-4 text-sm text-muted-foreground">
        リカバリーキーの作り直しは、古いキーが他人に知られた場合の対策にはなりません（サーバーが古い控えを残していると、古いキーでも開けるため）。知られた疑いがあるときは、鍵そのものを作り直す必要があります（今後対応します）。
      </p>
    </>
  )
}
