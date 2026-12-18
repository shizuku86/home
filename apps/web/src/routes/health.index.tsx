import { createFileRoute } from '@tanstack/react-router'

import { PageLoading } from '#/components/loading'
import { PageList } from '#/components/page-list'
import { SignInRequired } from '#/components/sign-in-required'
import { authClient } from '#/lib/auth-client'
import { healthPages } from '#/lib/health-pages'

export const Route = createFileRoute('/health/')({ component: Health })

function Health() {
  const session = authClient.useSession()
  if (session.isPending) return <PageLoading label="確認中…" />
  if (!session.data) return <SignInRequired />
  return (
    <main className="mx-auto max-w-2xl px-6 py-12">
      <h1 className="text-3xl font-semibold tracking-tight">健康</h1>
      <PageList pages={healthPages} />
    </main>
  )
}
