import { Link } from '@tanstack/react-router'
import { ArrowLeft } from 'lucide-react'

/**
 * A back link that stays at the top of the screen while the page scrolls,
 * so it can be pressed from anywhere on a long page.
 */
export function BackLink({
  to,
  children,
}: {
  to:
    | '/old'
    | '/old/library'
    | '/old/people'
    | '/old/routine'
    | '/old/cleaning'
    | '/old/settings'
    | '/old/settings/accounts'
  children: React.ReactNode
}) {
  return (
    <div className="pointer-events-none sticky top-2 z-30 mb-4">
      <Link
        className="pointer-events-auto inline-flex min-h-10 items-center gap-1 rounded-full border bg-background/95 px-4 text-sm font-medium shadow-sm backdrop-blur hover:bg-accent focus-visible:outline-2 focus-visible:outline-ring"
        to={to}
      >
        <ArrowLeft aria-hidden="true" className="size-4" /> {children}
      </Link>
    </div>
  )
}
