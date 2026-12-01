import { createFileRoute, Link } from '@tanstack/react-router'
import { useCallback, useEffect, useState } from 'react'
import { Copy, ShieldAlert, ShieldCheck, UserPlus } from 'lucide-react'
import { BackLink } from '#/components/back-link'
import { KeySetup, KeyUnlock, messageOf } from '#/components/key-forms'
import { PageLoading } from '#/components/loading'
import { Button } from '#/components/ui/button'
import {
  ACCOUNT_INVITE,
  VERIFY_LINK,
  InviteError,
  cancelInvite,
  createInvite,
  dismissAlert,
  settleInvites,
  vaultInvites,
} from '#/lib/invites'
import type { CreatedInvite, InviteKind, ServerInvite } from '#/lib/invites'
import { loadCrypto, useKeyring } from '#/lib/keyring'

export const Route = createFileRoute('/settings/contacts')({
  component: Contacts,
})

const methodLabel = {
  invite: 'あなたが招待',
  invited: 'あなたを招待',
  link: '確認リンク',
} as const

function Contacts() {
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
      <h1 className="mt-1 text-3xl font-semibold tracking-tight">
        相手の確認と招待
      </h1>
      <p className="mt-3 text-sm text-muted-foreground">
        共有する相手の鍵が本物かを、サーバーに頼らずに確かめます。確かめた鍵は、あなたの保管庫（あなただけが読める）に記録します。
      </p>
      {keyring.status === 'error' && (
        <p role="alert" className="mt-6 text-sm text-destructive">
          {keyring.error}
        </p>
      )}
      {keyring.status === 'not-set-up' && <KeySetup />}
      {keyring.status === 'locked' && <KeyUnlock />}
      {keyring.status === 'unlocked' && <Unlocked />}
    </main>
  )
}

function Unlocked() {
  const keyring = useKeyring()
  const { contacts, alerts } = vaultInvites(keyring.vault)
  const [invites, setInvites] = useState<ServerInvite[]>()
  const [message, setMessage] = useState<string>()
  const [numbers, setNumbers] = useState<Record<string, string>>({})
  const user = keyring.authUserId
  const updateVault = keyring.updateVault
  const ownKey = keyring.account?.signingPublicKey

  const settle = useCallback(async () => {
    if (!user) return
    try {
      setInvites(await settleInvites(user, updateVault))
    } catch (cause) {
      setMessage(messageOf(cause))
    }
  }, [user, updateVault])

  useEffect(() => {
    void settle()
  }, [settle])

  // Safety numbers of the pinned keys (4.2).
  const contactKeys = JSON.stringify(
    Object.entries(contacts).map(([id, contact]) => [
      id,
      contact.signingPublicKey,
    ]),
  )
  useEffect(() => {
    if (!ownKey) return
    let cancelled = false
    void loadCrypto().then(({ e2ee, sodium }) => {
      if (cancelled) return
      const next: Record<string, string> = {}
      for (const [id, key] of JSON.parse(contactKeys) as [string, string][])
        next[id] = e2ee.safetyNumberOf(sodium, ownKey, key)
      setNumbers(next)
    })
    return () => {
      cancelled = true
    }
  }, [ownKey, contactKeys])

  return (
    <>
      {message && (
        <p role="alert" className="mt-6 text-sm text-destructive">
          {message}
        </p>
      )}
      {alerts.map((alert) => (
        <section
          key={`${alert.inviteId}-${alert.at}`}
          role="alert"
          className="mt-6 rounded-2xl border border-destructive/50 bg-destructive/10 p-6 text-sm"
        >
          <h2 className="flex items-center gap-2 font-semibold text-destructive">
            <ShieldAlert className="size-4" aria-hidden="true" />「{alert.name}
            」さんの確認に失敗しました
          </h2>
          <p className="mt-2">
            招待やリンクを使った人の鍵が、確認の値と合いませんでした。サーバーが鍵をすり替えたか、招待のリンクとコードの両方が第三者に渡った可能性があります。この相手は確認済みにしていません。本人に別の方法で連絡して、確かめてください。
          </p>
          <Button
            className="mt-4"
            variant="outline"
            onClick={() =>
              void dismissAlert(updateVault, alert).catch((cause) =>
                setMessage(messageOf(cause)),
              )
            }
          >
            了解した
          </Button>
        </section>
      ))}

      <section className="mt-8 rounded-2xl border p-6">
        <h2 className="flex items-center gap-2 font-semibold">
          <ShieldCheck className="size-4" aria-hidden="true" />
          確認した相手
        </h2>
        {Object.keys(contacts).length === 0 ? (
          <p className="mt-2 text-sm text-muted-foreground">まだいません。</p>
        ) : (
          <ul className="mt-4 space-y-4" data-testid="contacts">
            {Object.entries(contacts).map(([id, contact]) => (
              <li key={id} className="rounded-xl bg-muted/50 p-4 text-sm">
                <p className="font-medium">{contact.name}</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {methodLabel[contact.method]}・
                  {new Date(contact.verifiedAt).toLocaleString('ja-JP')}
                </p>
                <p className="mt-2 text-xs text-muted-foreground">
                  本人確認番号（会って、または電話などで相手と読み合わせます）
                </p>
                <p className="mt-1 font-mono text-xs leading-relaxed tracking-wider">
                  {numbers[id] ?? '…'}
                </p>
              </li>
            ))}
          </ul>
        )}
      </section>

      <MakeInvite onCreated={settle} />

      <section className="mt-6 rounded-2xl border p-6">
        <h2 className="font-semibold">作った招待・確認リンク</h2>
        {invites === undefined ? (
          <p className="mt-2 text-sm text-muted-foreground">読み込み中…</p>
        ) : invites.length === 0 ? (
          <p className="mt-2 text-sm text-muted-foreground">ありません。</p>
        ) : (
          <ul className="mt-4 space-y-3" data-testid="invites">
            {invites.map((invite) => (
              <li
                key={invite.id}
                className="flex items-start justify-between gap-4 text-sm"
              >
                <div>
                  <p>
                    {invite.kind === ACCOUNT_INVITE ? '招待' : '確認リンク'}・
                    {inviteState(invite)}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    期限 {new Date(invite.expiresAt).toLocaleString('ja-JP')}
                  </p>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    if (!user) return
                    void cancelInvite(user, updateVault, invite.id)
                      .then(settle)
                      .catch((cause) => setMessage(messageOf(cause)))
                  }}
                >
                  取り消す
                </Button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  )
}

function inviteState(invite: ServerInvite) {
  if (invite.usedAt && invite.invitee)
    return `${invite.invitee.name}さんが使用（相手の確認待ち）`
  if (invite.usedAt) return '使用済み'
  if (invite.expiresAt <= Date.now()) return '期限切れ'
  if (invite.failedAttempts > 0)
    return `未使用（コードの失敗 ${invite.failedAttempts} 回）`
  return '未使用'
}

function MakeInvite({ onCreated }: { onCreated: () => Promise<void> }) {
  const keyring = useKeyring()
  const [created, setCreated] = useState<CreatedInvite & { kind: InviteKind }>()
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<string>()
  async function make(kind: InviteKind) {
    if (!keyring.authUserId || !keyring.account) return
    setBusy(true)
    setMessage(undefined)
    try {
      const invite = await createInvite({
        kind,
        user: keyring.authUserId,
        signingPublicKey: keyring.account.signingPublicKey,
        updateVault: keyring.updateVault,
      })
      setCreated({ ...invite, kind })
      await onCreated()
    } catch (cause) {
      setMessage(
        cause instanceof InviteError && cause.status === 403
          ? '新しいアカウントの招待は、管理者だけが作れます。'
          : messageOf(cause),
      )
    }
    setBusy(false)
  }
  return (
    <section className="mt-6 rounded-2xl border p-6">
      <h2 className="flex items-center gap-2 font-semibold">
        <UserPlus className="size-4" aria-hidden="true" />
        招待・確認リンクを作る
      </h2>
      <p className="mt-2 text-sm text-muted-foreground">
        リンクと本人確認コードは、
        <strong className="text-foreground">別々の方法</strong>
        で渡してください（例:
        リンクはメッセージで、コードは会って、または電話で）。両方が同じ経路で第三者に渡ると、なりすましを防げません。有効期限は7日、使えるのは1回です。
      </p>
      <div className="mt-4 flex flex-wrap gap-2">
        <Button disabled={busy} onClick={() => void make(ACCOUNT_INVITE)}>
          新しいアカウントに招待する
        </Button>
        <Button
          variant="outline"
          disabled={busy}
          onClick={() => void make(VERIFY_LINK)}
        >
          登録済みの人と確認する
        </Button>
      </div>
      {message && (
        <p role="alert" className="mt-4 text-sm text-destructive">
          {message}
        </p>
      )}
      {created && (
        <div className="mt-6 space-y-4 text-sm" data-testid="created-invite">
          <p className="font-medium">
            {created.kind === ACCOUNT_INVITE ? '招待' : '確認リンク'}
            を作りました。この表示は一度だけです。
          </p>
          <CopyField label="リンク" value={created.url} testId="invite-url" />
          <CopyField
            label="本人確認コード（リンクとは別の方法で渡す）"
            value={created.code}
            testId="invite-code"
          />
        </div>
      )}
    </section>
  )
}

function CopyField({
  label,
  value,
  testId,
}: {
  label: string
  value: string
  testId: string
}) {
  const [copied, setCopied] = useState(false)
  return (
    <div>
      <p className="text-xs text-muted-foreground">{label}</p>
      <div className="mt-1 flex items-start gap-2">
        <p
          data-testid={testId}
          className="min-w-0 flex-1 rounded-lg bg-muted p-3 font-mono text-xs break-all select-all"
        >
          {value}
        </p>
        <Button
          variant="outline"
          size="sm"
          aria-label={`${label}をコピー`}
          onClick={() =>
            void navigator.clipboard.writeText(value).then(
              () => setCopied(true),
              () => setCopied(false),
            )
          }
        >
          <Copy />
          {copied ? 'コピー済み' : 'コピー'}
        </Button>
      </div>
    </div>
  )
}
