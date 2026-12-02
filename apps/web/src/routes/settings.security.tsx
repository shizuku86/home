import { createFileRoute, Link, useNavigate } from '@tanstack/react-router'
import { useState } from 'react'
import { KeyRound, LogOut, Pencil, Trash2 } from 'lucide-react'
import { PageLoading } from '#/components/loading'
import { BackLink } from '#/components/back-link'
import { inputClassName } from '#/components/auth-card'
import { Button } from '#/components/ui/button'
import { authClient } from '#/lib/auth-client'
import { forgetDeviceKeys } from '#/lib/device-keys'
import { clearStored } from '#/lib/stored'

function defaultPasskeyName() {
  const userAgent = navigator.userAgent
  if (/iPhone/i.test(userAgent)) return 'iPhone'
  if (/iPad/i.test(userAgent)) return 'iPad'
  if (/Android/i.test(userAgent)) return 'Android端末'
  if (/Windows/i.test(userAgent)) return 'Windows PC'
  if (/Macintosh|Mac OS X/i.test(userAgent)) return 'Mac'
  if (/Linux/i.test(userAgent)) return 'Linux PC'
  return 'この端末'
}

export const Route = createFileRoute('/settings/security')({
  component: Security,
})

function Security() {
  const navigate = useNavigate()
  const session = authClient.useSession()
  const passkeys = authClient.useListPasskeys()
  const [message, setMessage] = useState<string>()
  const [passkeyName, setPasskeyName] = useState('')
  const [registeredPasskeyId, setRegisteredPasskeyId] = useState<string>()
  const [isNewPasskey, setIsNewPasskey] = useState(false)
  const [isNameDialogOpen, setIsNameDialogOpen] = useState(false)
  const [passkeyToDelete, setPasskeyToDelete] = useState<{
    id: string
    name: string
  }>()
  const [busy, setBusy] = useState(false)

  async function addPasskey() {
    setBusy(true)
    setMessage(undefined)
    // PRF enabled from the start, so this passkey can open the keys too
    // (docs/e2ee-design.md 2.6).
    const result = await authClient.passkey.addPasskey({
      extensions: { prf: {} },
    } as Parameters<typeof authClient.passkey.addPasskey>[0])
    setBusy(false)
    if (result.error) {
      setMessage('Passkey を追加できませんでした。')
      return
    }
    setRegisteredPasskeyId(result.data.id)
    setIsNewPasskey(true)
    setPasskeyName(defaultPasskeyName())
    setIsNameDialogOpen(true)
  }
  function editPasskeyName(id: string, name: string | null | undefined) {
    setRegisteredPasskeyId(id)
    setIsNewPasskey(false)
    setPasskeyName(name || 'Passkey')
    setMessage(undefined)
    setIsNameDialogOpen(true)
  }
  async function savePasskeyName() {
    const name = passkeyName.trim()
    if (!name || !registeredPasskeyId) return
    setBusy(true)
    const result = await authClient.passkey.updatePasskey({
      id: registeredPasskeyId,
      name,
    })
    setBusy(false)
    if (result.error) {
      setMessage('名前を保存できませんでした。Passkey 自体は登録済みです。')
      return
    }
    setRegisteredPasskeyId(undefined)
    setIsNewPasskey(false)
    setPasskeyName('')
    setIsNameDialogOpen(false)
    setMessage(
      isNewPasskey ? 'Passkey を追加しました。' : '名前を変更しました。',
    )
  }
  async function removePasskey(id: string) {
    setBusy(true)
    const result = await authClient.passkey.deletePasskey({ id })
    setBusy(false)
    if (!result.error) setPasskeyToDelete(undefined)
    setMessage(
      result.error
        ? 'Passkey を削除できませんでした。'
        : 'Passkey を削除しました。',
    )
  }
  async function signOut() {
    await authClient.signOut()
    // Nothing of the library, and no encryption key, stays in this browser.
    clearStored()
    if (!(await forgetDeviceKeys()))
      window.alert(
        'この端末に保持した暗号化の鍵を消せませんでした。ブラウザのサイトデータを削除してください。',
      )
    await navigate({ to: '/login' })
  }

  if (session.isPending) return <PageLoading label="確認中…" />
  if (!session.data)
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
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="text-sm text-muted-foreground">設定</p>
          <h1 className="mt-1 text-3xl font-semibold tracking-tight">
            セキュリティ
          </h1>
        </div>
        <Button variant="outline" onClick={signOut}>
          <LogOut />
          ログアウト
        </Button>
      </div>
      <section className="mt-8 rounded-2xl border p-6">
        <h2 className="font-semibold">アカウント</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          {session.data.user.email}
        </p>
      </section>
      <section className="mt-4 rounded-2xl border p-6">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="font-semibold">暗号化の鍵</h2>
            <p className="mt-1 text-sm leading-6 text-muted-foreground">
              マスターパスワードとリカバリーキーで守る、データ暗号化用の鍵（準備中）。
            </p>
          </div>
          <Button className="shrink-0" variant="outline" asChild>
            <Link to="/settings/keys">開く</Link>
          </Button>
        </div>
      </section>
      <section className="mt-4 rounded-2xl border p-6">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="font-semibold">相手の確認と招待</h2>
            <p className="mt-1 text-sm leading-6 text-muted-foreground">
              招待や確認リンクで、共有する相手の鍵を確かめます（準備中）。
            </p>
          </div>
          <Button className="shrink-0" variant="outline" asChild>
            <Link to="/settings/contacts">開く</Link>
          </Button>
        </div>
      </section>
      <section className="mt-4 rounded-2xl border p-6">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="font-semibold">Passkey</h2>
            <p className="mt-1 text-sm leading-6 text-muted-foreground">
              Face ID、指紋認証、端末のPINなどでログインできます。
            </p>
          </div>
          <Button className="shrink-0" onClick={addPasskey} disabled={busy}>
            <KeyRound />
            追加
          </Button>
        </div>
        <ul className="mt-5 space-y-2">
          {passkeys.data?.map((passkey) => (
            <li
              className="flex items-center justify-between rounded-lg bg-muted px-4 py-3 text-sm"
              key={passkey.id}
            >
              <span>{passkey.name || 'Passkey'}</span>
              <span className="flex items-center gap-1">
                <Button
                  size="icon"
                  variant="ghost"
                  aria-label={`${passkey.name || 'Passkey'}の名前を変更`}
                  onClick={() => editPasskeyName(passkey.id, passkey.name)}
                  disabled={busy}
                >
                  <Pencil />
                </Button>
                <Button
                  size="icon"
                  variant="ghost"
                  aria-label={`${passkey.name || 'Passkey'}を削除`}
                  onClick={() =>
                    setPasskeyToDelete({
                      id: passkey.id,
                      name: passkey.name || 'Passkey',
                    })
                  }
                  disabled={busy}
                >
                  <Trash2 />
                </Button>
              </span>
            </li>
          ))}
          {!passkeys.isPending && !passkeys.data?.length && (
            <li className="text-sm text-muted-foreground">
              まだ登録されていません。
            </li>
          )}
        </ul>
        {message && (
          <p className="mt-4 text-sm" role="status">
            {message}
          </p>
        )}
      </section>
      {isNameDialogOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 px-4"
          role="presentation"
        >
          <section
            className="w-full max-w-md rounded-2xl bg-background p-6 shadow-xl"
            role="dialog"
            aria-modal="true"
            aria-labelledby="passkey-dialog-title"
          >
            <h2 id="passkey-dialog-title" className="text-lg font-semibold">
              Passkey の名前
            </h2>
            <p className="mt-2 text-sm leading-6 text-muted-foreground">
              登録した Passkey を識別できる名前に変更できます。
            </p>
            <form
              className="mt-5"
              onSubmit={(event) => {
                event.preventDefault()
                void savePasskeyName()
              }}
            >
              <label className="text-sm font-medium" htmlFor="passkey-name">
                名前
              </label>
              <input
                id="passkey-name"
                className={`${inputClassName} mt-1.5`}
                value={passkeyName}
                onChange={(event) => setPasskeyName(event.target.value)}
                placeholder="例：iPhone、自宅PC"
                maxLength={64}
                disabled={busy}
                autoFocus
              />
              <div className="mt-6 flex justify-end gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    setIsNameDialogOpen(false)
                    setRegisteredPasskeyId(undefined)
                    if (isNewPasskey)
                      setMessage('Passkey を既定の名前で追加しました。')
                    setIsNewPasskey(false)
                  }}
                  disabled={busy}
                >
                  {isNewPasskey ? 'スキップ' : 'キャンセル'}
                </Button>
                <Button type="submit" disabled={busy || !passkeyName.trim()}>
                  名前を保存
                </Button>
              </div>
            </form>
          </section>
        </div>
      )}
      {passkeyToDelete && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 px-4"
          role="presentation"
        >
          <section
            className="w-full max-w-md rounded-2xl bg-background p-6 shadow-xl"
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="delete-passkey-title"
            aria-describedby="delete-passkey-description"
          >
            <h2 id="delete-passkey-title" className="text-lg font-semibold">
              Passkey を削除しますか？
            </h2>
            <p
              id="delete-passkey-description"
              className="mt-2 text-sm leading-6 text-muted-foreground"
            >
              「{passkeyToDelete.name}」を削除すると、この Passkey
              ではログインできなくなります。
            </p>
            <div className="mt-6 flex justify-end gap-2">
              <Button
                variant="outline"
                onClick={() => setPasskeyToDelete(undefined)}
                disabled={busy}
              >
                キャンセル
              </Button>
              <Button
                variant="destructive"
                onClick={() => removePasskey(passkeyToDelete.id)}
                disabled={busy}
                autoFocus
              >
                削除する
              </Button>
            </div>
          </section>
        </div>
      )}
    </main>
  )
}
