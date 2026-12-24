import { createFileRoute } from '@tanstack/react-router'

import { PageLoading } from '#/components/loading'
import { PageList } from '#/components/page-list'
import { SignInRequired } from '#/components/sign-in-required'
import { authClient } from '#/lib/auth-client'
import { settingsPages } from '#/lib/settings-pages'

import { textOf } from '#/lib/text/text'
import settingsText from '#/text/settings.gen'

const say = textOf(settingsText)
export const Route = createFileRoute('/old/settings/')({ component: Settings })

function Settings() {
  const session = authClient.useSession()
  if (session.isPending)
    return <PageLoading label={say('settings-index.label')} />
  if (!session.data) return <SignInRequired />
  return (
    <main className="mx-auto max-w-2xl px-6 py-12">
      <h1 className="text-3xl font-semibold tracking-tight">
        {say('settings-index.h1')}
      </h1>
      <PageList pages={settingsPages} />
    </main>
  )
}
