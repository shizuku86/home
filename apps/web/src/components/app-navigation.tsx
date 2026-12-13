import { Link, useRouterState } from '@tanstack/react-router'
import { useEffect } from 'react'
import {
  BookOpen,
  Clock,
  Home,
  Moon,
  Package,
  Plus,
  Newspaper,
  Settings,
  Users,
  Utensils,
} from 'lucide-react'

import { AccountMenu } from '#/components/account-menu'
import { ClockToApp } from '#/components/clock/clock-to-app'
import { ClockWatcher } from '#/components/clock/clock-watcher'
import { NightToApp } from '#/components/sleep/night-to-app'
import { SleepToApp } from '#/components/sleep/sleep-to-app'
import { appBridge } from '#/lib/app-bridge'
import { clearClock } from '#/lib/clock/clock-store'
import { SleepPrompt } from '#/components/sleep-prompt'
import { authClient } from '#/lib/auth-client'
import { forgetListView } from '#/lib/library-view-memory'
import { settingsPages } from '#/lib/settings-pages'
import { cn } from '#/lib/utils'

const destinations = [
  { to: '/', label: 'ホーム', icon: Home },
  { to: '/library', label: '蔵書', icon: BookOpen },
  { to: '/people', label: 'みんな', icon: Users },
  { to: '/sleep', label: '睡眠DB', icon: Moon },
  { to: '/meals', label: '食事・自炊', icon: Utensils },
  { to: '/items', label: '日用品・食品', icon: Package },
  { to: '/clock', label: '時計', icon: Clock },
] as const

const subLinkClassName =
  'flex min-h-11 items-center gap-2 rounded-lg px-3 py-2 text-sm hover:bg-accent focus-visible:outline-2 focus-visible:outline-ring'

export function AppNavigation({ children }: { children: React.ReactNode }) {
  const session = authClient.useSession()
  const pathname = useRouterState({
    select: (state) => state.location.pathname,
  })
  const inLibrary = pathname === '/library' || pathname.startsWith('/library/')
  const inSettings =
    pathname === '/settings' || pathname.startsWith('/settings/')
  // The list's sort and filters last only while the user stays in the
  // library; leaving it starts the next visit from the defaults.
  useEffect(() => {
    if (!inLibrary) forgetListView()
  }, [inLibrary])
  // One person's stopwatch and timers do not carry over to the next.
  const userId = session.data?.user.id
  const bridge = appBridge()
  useEffect(() => clearClock(), [userId])
  // In the Windows app, the app rings the clock, follows the sleep records
  // and the night settings, and has its night's events written to them; signed out, it is told to forget them, so this stays on every
  // page.
  const watcher = bridge ? (
    <>
      <ClockToApp bridge={bridge} />
      <SleepToApp bridge={bridge} />
      <NightToApp bridge={bridge} />
    </>
  ) : (
    <ClockWatcher />
  )
  if (!session.data || pathname === '/login' || pathname === '/setup')
    return (
      <>
        {bridge && watcher}
        {children}
      </>
    )

  return (
    <div className="min-h-screen">
      <a
        href="#page-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-lg focus:bg-background focus:p-3 focus:ring-2"
      >
        本文へ移動
      </a>
      <header className="flex h-14 items-center justify-between gap-4 border-b px-5">
        <Link
          className="text-sm font-semibold tracking-tight focus-visible:outline-2 focus-visible:outline-ring"
          to="/"
        >
          home.shizuku86.com
        </Link>
        <AccountMenu />
      </header>
      {watcher}
      <SleepPrompt user={session.data.user.id}>
        {(closed) => (
          <div
            className={cn(
              'transition-opacity lg:grid lg:grid-cols-[240px_minmax(0,1fr)]',
              closed && 'pointer-events-none opacity-40 select-none',
            )}
            // Faded and out of reach: no click, key or screen reader gets in.
            inert={closed}
            data-testid="app-body"
          >
            <aside className="border-b bg-muted/30 lg:sticky lg:top-0 lg:h-screen lg:overflow-y-auto lg:border-r lg:border-b-0">
              <nav
                aria-label="メインナビゲーション"
                className="flex flex-wrap gap-1 px-3 py-4 lg:flex-col"
              >
                {destinations.map(({ to, label, icon: Icon }) => (
                  <Link
                    key={to}
                    to={to}
                    activeOptions={{ exact: to === '/' }}
                    activeProps={{
                      className: 'bg-accent text-accent-foreground',
                      'aria-current': 'page',
                    }}
                    inactiveProps={{
                      className:
                        'text-muted-foreground hover:bg-accent hover:text-foreground',
                    }}
                    className="flex min-h-11 items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium focus-visible:outline-2 focus-visible:outline-ring"
                  >
                    <Icon aria-hidden="true" className="size-4 shrink-0" />
                    {label}
                  </Link>
                ))}
              </nav>
              {inLibrary && (
                <nav
                  aria-label="蔵書ナビゲーション"
                  className="border-t px-3 py-4"
                >
                  <p className="mb-2 px-3 text-xs font-medium text-muted-foreground">
                    蔵書メニュー
                  </p>
                  <div className="flex flex-wrap gap-1 lg:flex-col">
                    <Link
                      to="/library"
                      hash="registered-books"
                      // Keeps the list's sort and filters when already on it.
                      search={true}
                      className={subLinkClassName}
                    >
                      <BookOpen aria-hidden="true" className="size-4" />
                      蔵書一覧
                    </Link>
                    <Link
                      to="/library"
                      hash="book-registration"
                      // Keeps the list's sort and filters when already on it.
                      search={true}
                      className={subLinkClassName}
                    >
                      <Plus aria-hidden="true" className="size-4" />
                      本を登録
                    </Link>
                    <Link to="/library/magazines" className={subLinkClassName}>
                      <Newspaper aria-hidden="true" className="size-4" />
                      雑誌
                    </Link>
                  </div>
                </nav>
              )}
              {inSettings && (
                <nav
                  aria-label="設定ナビゲーション"
                  className="border-t px-3 py-4"
                >
                  <p className="mb-2 px-3 text-xs font-medium text-muted-foreground">
                    設定
                  </p>
                  <div className="flex flex-wrap gap-1 lg:flex-col">
                    <Link
                      to="/settings"
                      activeOptions={{ exact: true }}
                      activeProps={{
                        className: 'bg-accent',
                        'aria-current': 'page',
                      }}
                      className={subLinkClassName}
                    >
                      <Settings aria-hidden="true" className="size-4" />
                      設定のトップ
                    </Link>
                    {settingsPages.map(({ to, label, icon: Icon }) => (
                      <Link
                        key={to}
                        to={to}
                        activeProps={{
                          className: 'bg-accent',
                          'aria-current': 'page',
                        }}
                        className={subLinkClassName}
                      >
                        <Icon aria-hidden="true" className="size-4" />
                        {label}
                      </Link>
                    ))}
                  </div>
                </nav>
              )}
            </aside>
            <div id="page-content" tabIndex={-1} className="min-w-0">
              {children}
            </div>
          </div>
        )}
      </SleepPrompt>
    </div>
  )
}
