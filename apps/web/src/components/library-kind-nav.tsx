import { Link } from '@tanstack/react-router'
import { BookOpen, Newspaper } from 'lucide-react'

import { cn } from '#/lib/utils'

import { textOf } from '#/lib/text/text'
import appText from '#/text/app.gen'

const say = textOf(appText)
/**
 * Books and magazines are two libraries on two pages: the one on screen is
 * filled in, like a segmented control, and choosing it again changes
 * nothing.
 */
export function LibraryKindNav({
  current,
}: {
  current: 'books' | 'magazines'
}) {
  const options = [
    {
      kind: 'books',
      to: '/old/library',
      label: say('library-kind-nav.label'),
      icon: <BookOpen />,
    },
    {
      kind: 'magazines',
      to: '/old/library/magazines',
      label: say('app-navigation.link-3'),
      icon: <Newspaper />,
    },
  ] as const
  return (
    <nav
      aria-label={say('library-kind-nav.aria-label')}
      className="flex items-center gap-2"
    >
      <span className="text-xs font-medium text-muted-foreground">
        {say('library-kind-nav.span')}
      </span>
      <div className="inline-flex rounded-lg border bg-muted/40 p-0.5">
        {options.map((option) => {
          const here = option.kind === current
          return (
            <Link
              aria-current={here ? 'page' : undefined}
              className={cn(
                'inline-flex h-8 items-center gap-1.5 rounded-md px-3 text-xs font-medium whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-ring [&_svg]:size-3.5',
                here
                  ? 'bg-background text-foreground shadow-sm ring-1 ring-black/10'
                  : 'text-muted-foreground hover:text-foreground',
              )}
              key={option.kind}
              to={option.to}
            >
              {option.icon}
              {option.label}
            </Link>
          )
        })}
      </div>
    </nav>
  )
}
