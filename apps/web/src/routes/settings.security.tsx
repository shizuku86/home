import { createFileRoute, Link, useNavigate } from '@tanstack/react-router'
import { LogOut } from 'lucide-react'
import { PageLoading } from '#/components/loading'
import { SignInRequired } from '#/components/sign-in-required'
import { BackLink } from '#/components/back-link'
import { EncryptionSettings } from '#/components/key-forms/encryption-settings'
import { PasskeySection } from '#/components/security/passkey-section'
import { Button } from '#/components/ui/button'
import { authClient } from '#/lib/auth-client'
import { signOut } from '#/lib/sign-out'

export const Route = createFileRoute('/settings/security')({
  component: Security,
})

function Security() {
  const navigate = useNavigate()
  const session = authClient.useSession()

  async function leave() {
    await signOut()
    await navigate({ to: '/login' })
  }

  if (session.isPending) return <PageLoading label="確認中…" />
  if (!session.data) return <SignInRequired />
  return (
    <main className="mx-auto max-w-2xl px-6 py-12">
      <BackLink to="/settings">設定へ戻る</BackLink>
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="text-sm text-muted-foreground">設定</p>
          <h1 className="mt-1 text-3xl font-semibold tracking-tight">
            セキュリティ
          </h1>
        </div>
        <Button variant="outline" onClick={() => void leave()}>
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
      <EncryptionSettings />
      <section className="mt-4 rounded-2xl border p-6">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="font-semibold">招待</h2>
            <p className="mt-1 text-sm leading-6 text-muted-foreground">
              リンクを送って、新しい人にアカウントを作ってもらいます。
            </p>
          </div>
          <Button className="shrink-0" variant="outline" asChild>
            <Link to="/settings/invites">開く</Link>
          </Button>
        </div>
      </section>
      <PasskeySection />
    </main>
  )
}
