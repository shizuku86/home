import { Link } from '@tanstack/react-router'
import type { LucideIcon } from 'lucide-react'

import { textOf } from '#/lib/text/text'
import appText from '#/text/app.gen'

const say = textOf(appText)
/** A link of a section's menu in the side bar. */
export const subLinkClassName =
  'flex min-h-11 items-center gap-2 rounded-lg px-3 py-2 text-sm hover:bg-accent focus-visible:outline-2 focus-visible:outline-ring'

const activeProps = {
  className: 'bg-accent',
  'aria-current': 'page',
} as const

interface Page {
  to: string
  label: string
  icon: LucideIcon
}

/**
 * The menu of a section (設定, 健康) under the main navigation: its top
 * page, then each page in it.
 */
export function SubNavigation({
  label,
  top,
  pages,
}: {
  label: string
  top: Page
  pages: readonly Page[]
}) {
  return (
    <nav
      aria-label={say('sub-navigation.aria-label', { label })}
      className="border-t px-3 py-4"
    >
      <p className="mb-2 px-3 text-xs font-medium text-muted-foreground">
        {label}
      </p>
      <div className="flex flex-wrap gap-1 lg:flex-col">
        {[top, ...pages].map(({ to, label: name, icon: Icon }) => (
          <Link
            key={to}
            to={to}
            activeOptions={{ exact: to === top.to }}
            activeProps={activeProps}
            className={subLinkClassName}
          >
            <Icon aria-hidden="true" className="size-4" />
            {name}
          </Link>
        ))}
      </div>
    </nav>
  )
}
