import { Link, useRouterState } from '@tanstack/react-router'
import { useEffect } from 'react'
import {
  BookOpen,
  Clock,
  HeartPulse,
  Home,
  MessageCircle,
  Newspaper,
  Package,
  Plus,
  Quote,
  Settings,
  ShieldBan,
  Sparkles,
  Sunrise,
  Utensils,
} from 'lucide-react'

import { AccountMenu } from '#/components/account-menu'
import { ClockToApp } from '#/components/clock/clock-to-app'
import { ClockWatcher } from '#/components/clock/clock-watcher'
import { RingingDialog } from '#/components/clock/ringing-dialog'
import { ControlToApp } from '#/components/control/control-to-app'
import { PushToServer } from '#/components/control/push-to-server'
import { NightToApp } from '#/components/sleep/night-to-app'
import { SleepToApp } from '#/components/sleep/sleep-to-app'
import { appBridge, iosBridge } from '#/lib/app-bridge'
import { clearClock } from '#/lib/clock/clock-store'
import { SleepPrompt } from '#/components/sleep-prompt'
import { SubNavigation, subLinkClassName } from '#/components/sub-navigation'
import { authClient } from '#/lib/auth-client'
import { healthPages } from '#/lib/health-pages'
import { forgetListView } from '#/lib/library-view-memory'
import { settingsPages } from '#/lib/settings-pages'
import { clearTools } from '#/lib/utilities/tool-state'
import { AppControlCover } from '#/new-ui/cover/app-control-cover'
import { RoutineCover } from '#/new-ui/morning/routine-cover'
import { inNewUi } from '#/new-ui/new-ui-paths'
import { NewSleepPrompt } from '#/new-ui/sleep/new-sleep-prompt'
import { NewRingingDialog } from '#/new-ui/utilities/new-ringing-dialog'
import { cn } from '#/lib/utils'
import { textOf } from '#/lib/text/text'
import quotesText from '#/text/quotes.gen'

import appText from '#/text/app.gen'

const say = textOf(appText)
const destinations = [
  {
    to: '/old',
    get label() {
      return say('app-navigation.label')
    },
    icon: Home,
  },
  {
    to: '/old/routine',
    get label() {
      return say('settings-pages.label-4')
    },
    icon: Sunrise,
  },
  {
    to: '/old/monologue',
    get label() {
      return say('app-navigation.label-2')
    },
    icon: MessageCircle,
  },
  { to: '/old/quotes', label: textOf(quotesText)('title'), icon: Quote },
  {
    to: '/old/cleaning',
    get label() {
      return say('settings-pages.label-5')
    },
    icon: Sparkles,
  },
  {
    to: '/old/library',
    get label() {
      return say('app-navigation.label-3')
    },
    icon: BookOpen,
  },
  {
    to: '/old/health',
    get label() {
      return say('app-navigation.label-5')
    },
    icon: HeartPulse,
  },
  {
    to: '/old/meals',
    get label() {
      return say('app-navigation.label-6')
    },
    icon: Utensils,
  },
  {
    to: '/old/items',
    get label() {
      return say('app-navigation.label-7')
    },
    icon: Package,
  },
  {
    to: '/old/clock',
    get label() {
      return say('app-navigation.label-8')
    },
    icon: Clock,
  },
  {
    to: '/old/control',
    get label() {
      return say('app-navigation.label-9')
    },
    icon: ShieldBan,
  },
] as const

export function AppNavigation({ children }: { children: React.ReactNode }) {
  const session = authClient.useSession()
  const pathname = useRouterState({
    select: (state) => state.location.pathname,
  })
  const inLibrary =
    pathname === '/old/library' || pathname.startsWith('/old/library/')
  const inHealth =
    pathname === '/old/health' || pathname.startsWith('/old/health/')
  const inSettings =
    pathname === '/old/settings' || pathname.startsWith('/old/settings/')
  // The list's sort and filters last only while the user stays in the
  // library; leaving it starts the next visit from the defaults.
  useEffect(() => {
    if (!inLibrary) forgetListView()
  }, [inLibrary])
  // One person's stopwatch, timers and tools do not carry over to the next.
  const userId = session.data?.user.id
  const bridge = appBridge()
  // In the iOS app, the devices' hold and the sleep records are handed
  // over (the app shields itself for both), and while held the app itself
  // is covered too.
  const ios = bridge ? undefined : iosBridge()
  const iosControl = ios && (
    <>
      <ControlToApp bridge={ios} />
      <AppControlCover />
      <SleepToApp bridge={ios} />
      <PushToServer bridge={ios} />
    </>
  )
  useEffect(() => {
    clearClock()
    clearTools()
  }, [userId])
  // In the Windows app, the app rings the clock, follows the sleep records,
  // the night settings and the devices' hold (制御), and has its night's events written to them; signed out, it is told to forget them, so this stays on every
  // page.
  const watcher = bridge ? (
    <>
      <ClockToApp bridge={bridge} />
      <SleepToApp bridge={bridge} />
      <NightToApp bridge={bridge} />
      <ControlToApp bridge={bridge} />
    </>
  ) : (
    <>
      <ClockWatcher
        RingingWindow={inNewUi(pathname) ? NewRingingDialog : RingingDialog}
      />
      {iosControl}
    </>
  )
  // The new UI has a frame of its own (docs/new-ui.md); the alarms and
  // timers ring there too, and sleep comes first there as here.
  if (!session.data || pathname === '/login' || inNewUi(pathname))
    return (
      <>
        {bridge || (session.data && inNewUi(pathname)) ? watcher : iosControl}
        {!bridge && <RoutineCover />}
        {session.data && inNewUi(pathname) ? (
          <NewSleepPrompt user={session.data.user.id}>
            {(closed) => (
              // Out of reach while closed: no click, key or screen reader
              // gets in (the card above fades it).
              <div className="contents" inert={closed} data-testid="new-body">
                {children}
              </div>
            )}
          </NewSleepPrompt>
        ) : (
          children
        )}
      </>
    )

  return (
    <div className="flex-1">
      <a
        href="#page-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-lg focus:bg-background focus:p-3 focus:ring-2"
      >
        {say('app-navigation.a')}
      </a>
      <header className="flex h-14 items-center justify-between gap-4 border-b px-5">
        <Link
          className="text-sm font-semibold tracking-tight focus-visible:outline-2 focus-visible:outline-ring"
          to="/old"
        >
          home.shizuku86.com
        </Link>
        <AccountMenu />
      </header>
      {watcher}
      {!bridge && <RoutineCover />}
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
                aria-label={say('app-navigation.aria-label')}
                className="flex flex-wrap gap-1 px-3 py-4 lg:flex-col"
              >
                {destinations.map(({ to, label, icon: Icon }) => (
                  <Link
                    key={to}
                    to={to}
                    activeOptions={{ exact: to === '/old' }}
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
                  aria-label={say('app-navigation.aria-label-2')}
                  className="border-t px-3 py-4"
                >
                  <p className="mb-2 px-3 text-xs font-medium text-muted-foreground">
                    {say('app-navigation.p')}
                  </p>
                  <div className="flex flex-wrap gap-1 lg:flex-col">
                    <Link
                      to="/old/library"
                      hash="registered-books"
                      // Keeps the list's sort and filters when already on it.
                      search={true}
                      className={subLinkClassName}
                    >
                      <BookOpen aria-hidden="true" className="size-4" />
                      {say('app-navigation.link')}
                    </Link>
                    <Link
                      to="/old/library"
                      hash="book-registration"
                      // Keeps the list's sort and filters when already on it.
                      search={true}
                      className={subLinkClassName}
                    >
                      <Plus aria-hidden="true" className="size-4" />
                      {say('app-navigation.link-2')}
                    </Link>
                    <Link
                      to="/old/library/magazines"
                      className={subLinkClassName}
                    >
                      <Newspaper aria-hidden="true" className="size-4" />
                      {say('app-navigation.link-3')}
                    </Link>
                  </div>
                </nav>
              )}
              {inHealth && (
                <SubNavigation
                  label={say('app-navigation.label-5')}
                  top={{
                    to: '/old/health',
                    label: say('app-navigation.label-10'),
                    icon: HeartPulse,
                  }}
                  pages={healthPages}
                />
              )}
              {inSettings && (
                <SubNavigation
                  label={say('account-menu.link-2')}
                  top={{
                    to: '/old/settings',
                    label: say('app-navigation.label-11'),
                    icon: Settings,
                  }}
                  pages={settingsPages}
                />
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
