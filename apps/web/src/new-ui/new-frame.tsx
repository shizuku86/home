import { Link } from '@tanstack/react-router'
import { ArrowLeft } from 'lucide-react'

import { Loading } from '#/components/loading'
import { SignInRequired } from '#/components/sign-in-required'
import { SourceLinks } from '#/components/source-links'
import { useActingAccount } from '#/lib/acting-account'
import { authClient } from '#/lib/auth-client'
import { NewAccountButton } from './new-account-button'
import { NewAccountContext } from './new-account-context'
import { NewMenu } from './menu/new-menu'
import { textScale } from './accessibility/text-size'
import { useTextSize } from './accessibility/use-text-size'

import { textOf } from '#/lib/text/text'
import newHomeText from '#/text/new-home.gen'

const say = textOf(newHomeText)

/** The pages ← goes back to, and how it is read. */
const backLabels = {
  '/new': 'back-home',
  '/new/settings': 'back-settings',
  '/new/profile': 'back-profile',
} as const

/**
 * The frame of every page of the new UI (docs/new-ui.md), as Twitter's:
 * the left column (the menu, and the person at its foot), the page
 * in the middle and the right column, cut apart by lines. Only the middle
 * moves when the page scrolls; the two columns stay. Narrower, the right
 * column goes, then the left one shrinks to icons; on a phone the page
 * alone, under a bar with the person's icon and over one with the menu.
 * For signed-in users only.
 */
export function NewFrame({
  title,
  subtitle,
  back,
  side,
  children,
}: {
  /** The page's name, at the top of the middle column. */
  title: React.ReactNode
  /** A small line under the name, such as the person's ID. */
  subtitle?: React.ReactNode
  /** Where ← in the top bar goes back to; none without it. */
  back?: keyof typeof backLabels
  /** What the top of the right column shows, such as the clock. */
  side?: React.ReactNode
  children: React.ReactNode
}) {
  const session = authClient.useSession()
  const account = useActingAccount()
  const size = useTextSize()
  if (session.isPending) return <Loading />
  if (!session.data) return <SignInRequired />
  return (
    <NewAccountContext value={account}>
      <div
        className="new-ui flex flex-1 justify-center bg-n-bg text-n-ink"
        style={{ '--n-text-scale': textScale(size) } as React.CSSProperties}
      >
        <div
          data-testid="new-left"
          className="sticky top-0 hidden h-dvh w-[88px] shrink-0 flex-col justify-between border-r border-n-line px-2 py-3 sm:flex xl:w-[275px]"
        >
          <div className="flex flex-col gap-2">
            <Link
              to="/new"
              className="rounded-full py-2 text-center text-n-body font-bold tracking-tight hover:bg-n-surface focus-visible:outline-2 focus-visible:outline-n-accent xl:self-start xl:px-3 xl:text-left xl:text-n-xl"
            >
              {say('brand')}
            </Link>
            <NewMenu layout="side" />
          </div>
          <div className="xl:hidden">
            <NewAccountButton layout="column" />
          </div>
          <div className="hidden xl:block">
            <NewAccountButton layout="wide" />
          </div>
        </div>
        <div className="flex w-full max-w-[600px] min-w-0 flex-col border-n-line sm:border-r">
          <header className="sticky top-0 z-10 flex h-14 items-center justify-between gap-2 border-b border-n-line bg-n-bg/90 px-4 backdrop-blur">
            <div className="flex min-w-0 items-center gap-2">
              {/* On a phone, the person is at the top left. */}
              <div className="-ml-1 sm:hidden">
                <NewAccountButton layout="bar" />
              </div>
              {back && (
                <Link
                  to={back}
                  aria-label={say(backLabels[back])}
                  className="-ml-2 hidden size-9 shrink-0 items-center justify-center rounded-full hover:bg-n-surface focus-visible:outline-2 focus-visible:outline-n-accent sm:flex"
                >
                  <ArrowLeft aria-hidden="true" className="size-5" />
                </Link>
              )}
              <div className="min-w-0 leading-tight">
                <h1 className="truncate text-n-xl font-bold">{title}</h1>
                {subtitle !== undefined && (
                  <p className="truncate text-n-xs text-n-muted">{subtitle}</p>
                )}
              </div>
            </div>
            <Link
              to="/"
              className="shrink-0 text-n-sm text-n-muted hover:text-n-ink hover:underline lg:hidden"
            >
              {say('back')}
            </Link>
          </header>
          <main id="page-content" className="flex-1 pb-16">
            {children}
          </main>
          {/* On a phone, the menu is across the foot. */}
          <div className="fixed inset-x-0 bottom-0 z-10 border-t border-n-line bg-n-bg pb-[env(safe-area-inset-bottom)] sm:hidden">
            <NewMenu layout="bar" />
          </div>
        </div>
        <aside
          data-testid="new-right"
          className="sticky top-0 hidden h-dvh w-[350px] shrink-0 flex-col justify-between px-6 py-3 lg:flex"
        >
          <div className="flex flex-col gap-4">
            {side}
            <Link
              to="/"
              className="self-start text-n-sm text-n-muted hover:text-n-ink hover:underline"
            >
              {say('back')}
            </Link>
          </div>
          {/* What the footer shows on the current pages. */}
          <SourceLinks className="text-n-xs text-n-muted [&_a:hover]:text-n-ink" />
        </aside>
      </div>
    </NewAccountContext>
  )
}
