import { Link, useRouter, useRouterState } from '@tanstack/react-router'
import { ArrowLeft, PanelRight } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'

import { Avatar } from '#/components/avatar'
import { Loading } from '#/components/loading'
import { SignInRequired } from '#/components/sign-in-required'
import { cn } from '#/lib/utils'
import { useActingAccount } from '#/lib/acting-account'
import { authClient } from '#/lib/auth-client'
import { NewAccountButton } from './new-account-button'
import { NewAccountContext } from './new-account-context'
import { NewMenu } from './menu/new-menu'
import { NewRightPanelContext } from './new-right-panel'
import { NewSheet } from './new-sheet'
import { NewStandardAside } from './new-standard-aside'
import { goUp, upNow } from './phone/phone-history'
import { seenUpTo } from './phone/seen-pages'
import { isPhone } from './phone/slide'
import { usePhoneSwipe } from './phone/use-phone-swipe'
import { useRightColumn } from './use-right-column'
import { useShownAccount } from './use-shown-account'
import { textScale } from './accessibility/text-size'
import { useTextSize } from './accessibility/use-text-size'

import { textOf } from '#/lib/text/text'
import newHomeText from '#/text/new-home.gen'

const say = textOf(newHomeText)

/**
 * How far the left column stands from the left: as if the usual columns
 * (left, a 600px middle and, from lg, the 390px right) were centred,
 * whatever the page's own widths are.
 */
const frameStart =
  'sm:pl-[max(0px,calc((100%_-_688px)/2))] lg:pl-[max(0px,calc((100%_-_1078px)/2))] xl:pl-[max(0px,calc((100%_-_1250px)/2))]'

/** The pages ← goes back to, and how it is read. */
const backLabels = {
  '/': 'back-home',
  '/settings': 'back-settings',
  '/utilities': 'back-utilities',
  '/profile': 'back-profile',
  '/life': 'back-life',
  '/life/meals': 'back-meals',
  '/library': 'back-library',
} as const

/**
 * The frame of every page of the new UI (docs/new-ui.md), as Twitter's:
 * the left column (the menu, and the person at its foot), the page
 * in the middle and the right column, cut apart by lines. Only the middle
 * moves when the page scrolls; the two columns stay. Narrower, the right
 * column goes, then the left one shrinks to icons; on a phone the page
 * alone, under a bar with the person's icon (or ←) and over the menu.
 * For signed-in users only.
 */
export function NewFrame({
  title,
  subtitle,
  headerEnd,
  back,
  side,
  aside,
  split = false,
  wide = false,
  children,
}: {
  /** The page's name, at the top of the middle column. */
  title: React.ReactNode
  /** A small line under the name, such as the person's ID. */
  subtitle?: React.ReactNode
  /** What stands at the right of the name's line, such as the library's search. */
  headerEnd?: React.ReactNode
  /** Where ← in the top bar goes back to; none without it. */
  back?: keyof typeof backLabels
  /** What the top of the right column shows, such as the clock. */
  side?: React.ReactNode
  /**
   * The page's own right column, in place of the usual one (the way back
   * and where the code comes from), such as the library's search.
   */
  aside?: React.ReactNode
  /**
   * The middle narrow and the right column wide, as Twitter's settings: a
   * list in the middle, what is chosen on the right. Narrower, the right
   * column goes, so the page shows one or the other in the middle and ←
   * is only there.
   */
  split?: boolean
  /**
   * The middle wide and the right column narrow, for a page of many
   * things side by side, such as the library's covers.
   */
  wide?: boolean
  children: React.ReactNode
}) {
  const session = authClient.useSession()
  const account = useActingAccount()
  const size = useTextSize()
  // On a phone, the menu slid in from the left; narrower than the right
  // column, that column slid in from the right.
  const [menuOpen, setMenuOpen] = useState(false)
  const [rightOpen, setRightOpen] = useState(false)
  const rightStands = useRightColumn()
  const pathname = useRouterState({
    select: (state) => state.location.pathname,
  })
  const router = useRouter()
  // To the right: a page in a category, the category, the home, the menu.
  usePhoneSwipe(() => {
    if (goUp(router)) return
    setRightOpen(false)
    setMenuOpen(true)
  })
  // Another page, or the column now beside the page: nothing slid in.
  useEffect(() => {
    setMenuOpen(false)
    setRightOpen(false)
  }, [pathname])
  useEffect(() => {
    if (rightStands) setRightOpen(false)
  }, [rightStands])
  const rightPanel = useMemo(
    () => ({
      open: () => {
        if (window.matchMedia('(min-width: 64rem)').matches) return
        setMenuOpen(false)
        setRightOpen(true)
      },
    }),
    [],
  )
  // A split page shows its right column in the middle when narrower.
  const hasRight = !split && (aside !== undefined || side !== undefined)
  const right = aside ?? <NewStandardAside>{side}</NewStandardAside>
  if (session.isPending) return <Loading />
  if (!session.data) return <SignInRequired />
  return (
    <NewAccountContext value={account}>
      <NewRightPanelContext value={rightPanel}>
        <div
          // The left column stands where it would on a page of the usual
          // widths, centred: the same on every page (docs/new-ui.md). A wide
          // page grows to the right of it; nothing moves the left column.
          className={cn(
            'new-ui flex flex-1 justify-center bg-n-bg text-n-ink sm:justify-start',
            frameStart,
          )}
          style={{ '--n-text-scale': textScale(size) } as React.CSSProperties}
        >
          <div
            data-testid="new-left"
            className="sticky top-0 hidden h-dvh w-[88px] shrink-0 flex-col justify-between border-r border-n-line px-2 py-3 sm:flex xl:w-[260px] xl:pl-0"
          >
            <div className="flex flex-col gap-2">
              <Link
                to="/"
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
          <div
            className={cn(
              'flex w-full max-w-[600px] min-w-0 flex-col border-n-line sm:border-r',
              split && 'lg:max-w-[390px]',
              wide && 'sm:max-w-[960px]',
            )}
          >
            <header className="sticky top-0 z-10 flex h-14 items-center justify-between gap-2 border-b border-n-line bg-n-bg/90 px-4 backdrop-blur">
              <div className="flex min-w-0 items-center gap-2">
                {/* On a phone, the person is at the top left, as on Twitter;
                  a page with a way back has ← there instead. */}
                {!back && (
                  <div className="-ml-1 sm:hidden">
                    <MenuOpener onOpen={() => setMenuOpen(true)} />
                  </div>
                )}
                {back && (
                  <BackButton to={back} className={cn(split && 'lg:hidden')} />
                )}
                <div className="min-w-0 leading-tight">
                  <h1 className="truncate text-n-xl font-bold">{title}</h1>
                  {subtitle !== undefined && (
                    <p className="truncate text-n-xs text-n-muted">
                      {subtitle}
                    </p>
                  )}
                </div>
              </div>
              {headerEnd !== undefined && (
                <div className="ml-auto max-w-[320px] min-w-0 flex-1">
                  {headerEnd}
                </div>
              )}
              {hasRight && (
                <button
                  type="button"
                  aria-haspopup="dialog"
                  aria-label={say('right.open')}
                  title={say('right.open')}
                  className="-mr-2 flex size-9 shrink-0 items-center justify-center rounded-full hover:bg-n-surface focus-visible:outline-2 focus-visible:outline-n-accent lg:hidden"
                  onClick={rightPanel.open}
                >
                  <PanelRight aria-hidden="true" className="size-5" />
                </button>
              )}
            </header>
            <main id="page-content" className="flex-1 pb-16">
              {children}
            </main>
            {/* On a phone, the menu is across the foot. */}
            <div className="n-bar fixed inset-x-0 bottom-0 z-10 border-t border-n-line bg-n-bg pb-[env(safe-area-inset-bottom)] sm:hidden">
              <NewMenu layout="bar" />
            </div>
          </div>
          <aside
            data-testid="new-right"
            className={cn(
              'sticky top-0 hidden h-dvh shrink-0 flex-col lg:flex',
              split
                ? 'w-[600px] shrink overflow-y-auto border-r border-n-line'
                : wide
                  ? 'w-[300px] pr-4 pl-6'
                  : 'w-[390px] pr-4 pl-8',
            )}
          >
            {!rightOpen && right}
          </aside>
        </div>
        {menuOpen && (
          <NewSheet
            side="left"
            label={say('menu')}
            onClose={() => setMenuOpen(false)}
          >
            <div className="flex flex-col gap-3">
              <NewAccountButton layout="drawer" />
              <NewMenu layout="drawer" />
            </div>
          </NewSheet>
        )}
        {rightOpen && hasRight && (
          <NewSheet
            side="right"
            label={say('right')}
            onClose={() => setRightOpen(false)}
          >
            {right}
          </NewSheet>
        )}
      </NewRightPanelContext>
    </NewAccountContext>
  )
}

/**
 * On a phone, the person's icon at the top left, as on Twitter: it slides
 * the menu in (the profile and the accounts are at its top).
 */
function MenuOpener({ onOpen }: { onOpen: () => void }) {
  const shown = useShownAccount()
  if (!shown) return <span className="block size-10" />
  return (
    <button
      type="button"
      aria-haspopup="dialog"
      aria-label={say('menu.open')}
      className="flex rounded-full p-1 hover:bg-n-surface focus-visible:outline-2 focus-visible:outline-n-accent"
      onClick={onOpen}
    >
      <Avatar
        name={shown.name}
        url={shown.icon}
        className="size-8 bg-n-line text-n-muted"
      />
    </button>
  )
}

/**
 * ← at the top left: back to the page before when that is `to` (as the
 * browser's own back), or else to `to` in place of this page. Neither
 * adds a page to the history, so going back never runs on for ever. On a
 * phone, one level up, as a swipe: a page opened from the home goes back
 * to it.
 */
function BackButton({
  to,
  className,
}: {
  to: keyof typeof backLabels
  className?: string
}) {
  const router = useRouter()
  const [fromHome, setFromHome] = useState(false)
  useEffect(() => {
    setFromHome(isPhone() && upNow(router)?.to === '/')
  }, [router])
  return (
    <Link
      to={to}
      replace
      aria-label={say(backLabels[fromHome ? '/' : to])}
      className={cn(
        '-ml-2 flex size-9 shrink-0 items-center justify-center rounded-full hover:bg-n-surface focus-visible:outline-2 focus-visible:outline-n-accent',
        className,
      )}
      onClick={(event) => {
        // A new tab or window is left to the link.
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)
          return
        if (isPhone()) {
          event.preventDefault()
          goUp(router)
          return
        }
        const index = router.state.location.state.__TSR_index
        if (index < 1 || seenUpTo(index)[index - 1] !== to) return
        event.preventDefault()
        router.history.back()
      }}
    >
      <ArrowLeft aria-hidden="true" className="size-5" />
    </Link>
  )
}
