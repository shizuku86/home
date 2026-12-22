import { Link } from '@tanstack/react-router'

import { Loading } from '#/components/loading'
import { SignInRequired } from '#/components/sign-in-required'
import { authClient } from '#/lib/auth-client'

import { textOf } from '#/lib/text/text'
import newHomeText from '#/text/new-home.gen'

const say = textOf(newHomeText)

/**
 * The frame of every page of the new UI (docs/new-ui.md): its own header
 * in place of the current one, for signed-in users only.
 */
export function NewFrame({ children }: { children: React.ReactNode }) {
  const session = authClient.useSession()
  if (session.isPending) return <Loading />
  if (!session.data) return <SignInRequired />
  return (
    <div className="new-ui flex-1 bg-n-bg text-n-ink">
      <header className="sticky top-0 z-10 border-b border-n-line bg-n-bg">
        <div className="mx-auto flex h-14 max-w-[640px] items-center justify-between px-4">
          <span className="text-lg font-bold tracking-tight">
            {say('brand')}
          </span>
          <Link
            to="/"
            className="text-sm text-n-muted hover:text-n-ink hover:underline"
          >
            {say('back')}
          </Link>
        </div>
      </header>
      <main id="page-content" className="mx-auto max-w-[640px] px-4 pb-16">
        {children}
      </main>
    </div>
  )
}
