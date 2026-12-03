import { createFileRoute, Link } from '@tanstack/react-router'
import { ChevronRight } from 'lucide-react'

import { PageLoading } from '#/components/loading'
import { Button } from '#/components/ui/button'
import { authClient } from '#/lib/auth-client'
import { settingsPages } from '#/lib/settings-pages'

export const Route = createFileRoute('/settings/')({ component: Settings })

function Settings() {
  const session = authClient.useSession()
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
      <h1 className="text-3xl font-semibold tracking-tight">設定</h1>
      <ul className="mt-8 grid gap-2">
        {settingsPages.map(({ to, label, description, icon: Icon }) => (
          <li key={to}>
            <Link
              className="flex min-h-16 items-center gap-4 rounded-2xl border px-5 py-3 hover:bg-accent focus-visible:outline-2 focus-visible:outline-ring"
              to={to}
            >
              <Icon aria-hidden="true" className="size-5 shrink-0" />
              <span className="min-w-0 flex-1">
                <span className="block font-medium">{label}</span>
                <span className="block text-sm text-muted-foreground">
                  {description}
                </span>
              </span>
              <ChevronRight
                aria-hidden="true"
                className="size-4 text-muted-foreground"
              />
            </Link>
          </li>
        ))}
      </ul>
    </main>
  )
}
