import { createFileRoute } from '@tanstack/react-router'

import { PageLoading } from '#/components/loading'
import { PageList } from '#/components/page-list'
import { SignInRequired } from '#/components/sign-in-required'
import { authClient } from '#/lib/auth-client'
import { healthPages } from '#/lib/health-pages'

import { textOf } from '#/lib/text/text'
import healthText from '#/text/health.gen'

const say = textOf(healthText)
export const Route = createFileRoute('/old/health/')({ component: Health })

function Health() {
  const session = authClient.useSession()
  if (session.isPending)
    return <PageLoading label={say('health-index.label')} />
  if (!session.data) return <SignInRequired />
  return (
    <main className="mx-auto max-w-2xl px-6 py-12">
      <h1 className="text-3xl font-semibold tracking-tight">
        {say('health-index.h1')}
      </h1>
      <PageList pages={healthPages} />
    </main>
  )
}
