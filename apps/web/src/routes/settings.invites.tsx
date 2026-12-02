import { createFileRoute, Link } from '@tanstack/react-router'
import { useCallback, useEffect, useState } from 'react'
import { Check, Copy, UserPlus } from 'lucide-react'
import { BackLink } from '#/components/back-link'
import { PageLoading } from '#/components/loading'
import { Button } from '#/components/ui/button'
import { authClient } from '#/lib/auth-client'
import {
  cancelInvite,
  createInvite,
  inviteUrl,
  listInvites,
} from '#/lib/invites'
import type { ServerInvite } from '#/lib/invites'

export const Route = createFileRoute('/settings/invites')({
  component: Invites,
})

function errorText(cause: unknown) {
  return cause instanceof Error && cause.name !== 'TypeError'
    ? cause.message
    : '処理できませんでした。通信を確かめて、もう一度お試しください。'
}

function Invites() {
  const session = authClient.useSession()
  const user = session.data?.user.id
  const [invites, setInvites] = useState<ServerInvite[]>()
  const [created, setCreated] = useState<string>()
  const [copied, setCopied] = useState(false)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<string>()

  const load = useCallback(async () => {
    try {
      setInvites((await listInvites()).invites)
    } catch (cause) {
      setMessage(errorText(cause))
    }
  }, [])
  useEffect(() => {
    if (user) void load()
  }, [user, load])

  if (session.isPending) return <PageLoading label="確認中…" />
  if (!user)
    return (
      <main className="mx-auto max-w-xl px-6 py-16">
        <h1 className="text-2xl font-semibold">ログインが必要です</h1>
        <Button className="mt-6" asChild>
          <Link to="/login">ログインへ</Link>
        </Button>
      </main>
    )

  async function create() {
    if (!user) return
    setBusy(true)
    setMessage(undefined)
    setCopied(false)
    try {
      const { id } = await createInvite(user)
      setCreated(inviteUrl(id))
      await load()
    } catch (cause) {
      setMessage(errorText(cause))
    }
    setBusy(false)
  }

  async function cancel(id: string) {
    if (!user) return
    setBusy(true)
    try {
      await cancelInvite(id, user)
      await load()
    } catch (cause) {
      setMessage(errorText(cause))
    }
    setBusy(false)
  }

  const now = Date.now()
  const open = invites?.filter((i) => !i.usedAt && i.expiresAt > now) ?? []
  const used = invites?.filter((i) => i.usedAt) ?? []

  return (
    <main className="mx-auto max-w-2xl px-6 py-12">
      <BackLink to="/settings/security">設定へ戻る</BackLink>
      <h1 className="mt-1 text-3xl font-semibold tracking-tight">招待</h1>
      <p className="mt-3 text-sm text-muted-foreground">
        リンクを送ると、相手はそこからアカウントを作れます。1つのリンクで1人、7日間有効です。
      </p>

      <section className="mt-8 rounded-2xl border p-6">
        <Button onClick={() => void create()} disabled={busy}>
          <UserPlus />
          招待リンクを作る
        </Button>
        {created && (
          <div className="mt-4 flex items-center gap-2">
            <p
              data-testid="invite-url"
              className="min-w-0 flex-1 rounded-lg bg-muted px-3 py-2 font-mono text-sm break-all select-all"
            >
              {created}
            </p>
            <Button
              variant="outline"
              onClick={() => {
                void navigator.clipboard.writeText(created).then(() => {
                  setCopied(true)
                })
              }}
            >
              {copied ? <Check /> : <Copy />}
              {copied ? 'コピーしました' : 'コピー'}
            </Button>
          </div>
        )}
        {message && (
          <p role="alert" className="mt-4 text-sm text-destructive">
            {message}
          </p>
        )}
      </section>

      {open.length > 0 && (
        <section className="mt-6">
          <h2 className="font-semibold">未使用のリンク</h2>
          <ul className="mt-3 divide-y rounded-2xl border">
            {open.map((invite) => (
              <li
                key={invite.id}
                className="flex items-center justify-between gap-4 px-4 py-3 text-sm"
              >
                <span className="min-w-0 font-mono break-all">
                  {inviteUrl(invite.id)}
                </span>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={busy}
                  onClick={() => void cancel(invite.id)}
                >
                  取り消す
                </Button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {used.length > 0 && (
        <section className="mt-6">
          <h2 className="font-semibold">招待した人</h2>
          <ul className="mt-3 divide-y rounded-2xl border">
            {used.map((invite) => (
              <li key={invite.id} className="px-4 py-3 text-sm">
                {invite.invitee?.name ?? '（削除されたアカウント）'}
                <span className="ml-2 text-muted-foreground">
                  {new Date(invite.usedAt ?? 0).toLocaleDateString('ja-JP')}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </main>
  )
}
