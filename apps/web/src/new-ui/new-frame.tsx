import { Link } from '@tanstack/react-router'

import { Loading } from '#/components/loading'
import { SignInRequired } from '#/components/sign-in-required'
import { useActingAccount } from '#/lib/acting-account'
import { authClient } from '#/lib/auth-client'
import { NewAccountButton } from './new-account-button'

import { textOf } from '#/lib/text/text'
import newHomeText from '#/text/new-home.gen'

const say = textOf(newHomeText)

/**
 * The frame of every page of the new UI (docs/new-ui.md), as Twitter's:
 * the left column (the menu, later, and the person at its foot), the page
 * in the middle and the right column, cut apart by lines. Narrower, the
 * right column goes, then the left one shrinks to icons; on a phone the
 * page alone, under a bar with the person's icon. For signed-in users only.
 */
export function NewFrame({
  title,
  children,
}: {
  /** The page's name, at the top of the middle column. */
  title: string
  children: React.ReactNode
}) {
  const session = authClient.useSession()
  const account = useActingAccount()
  if (session.isPending) return <Loading />
  if (!session.data) return <SignInRequired />
  return (
    <div className="new-ui flex flex-1 justify-center bg-n-bg text-n-ink">
      <div
        data-testid="new-left"
        className="sticky top-0 hidden h-dvh w-[88px] shrink-0 flex-col justify-between border-r border-n-line px-2 py-3 sm:flex xl:w-[275px] xl:px-3"
      >
        <span className="py-2 text-center text-base font-bold tracking-tight xl:px-3 xl:text-left xl:text-xl">
          {say('brand')}
        </span>
        <div className="xl:hidden">
          <NewAccountButton account={account} layout="column" />
        </div>
        <div className="hidden xl:block">
          <NewAccountButton account={account} layout="wide" />
        </div>
      </div>
      <div className="flex w-full max-w-[600px] min-w-0 flex-col border-n-line sm:border-r">
        <header className="sticky top-0 z-10 flex h-14 items-center justify-between border-b border-n-line bg-n-bg px-4">
          <div className="flex items-center gap-2">
            {/* On a phone, the person is at the top left. */}
            <div className="-ml-1 sm:hidden">
              <NewAccountButton account={account} layout="bar" />
            </div>
            <h1 className="text-xl font-bold">{title}</h1>
          </div>
          <Link
            to="/"
            className="text-sm text-n-muted hover:text-n-ink hover:underline lg:hidden"
          >
            {say('back')}
          </Link>
        </header>
        <main id="page-content" className="flex-1 px-4 pb-16">
          {children}
        </main>
      </div>
      <aside
        data-testid="new-right"
        className="sticky top-0 hidden h-dvh w-[350px] shrink-0 px-6 py-3 lg:block"
      >
        <Link
          to="/"
          className="text-sm text-n-muted hover:text-n-ink hover:underline"
        >
          {say('back')}
        </Link>
      </aside>
    </div>
  )
}
