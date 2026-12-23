import { Link, useRouterState } from '@tanstack/react-router'

import { cn } from '#/lib/utils'
import { isMenuItemOpen, newMenuItems } from './new-menu-items'

import { textOf } from '#/lib/text/text'
import newHomeText from '#/text/new-home.gen'

const say = textOf(newHomeText)

/**
 * The new UI's menu, as Twitter's: each item an icon and its name, the
 * page shown in bold. As there, an item is pressed anywhere across the
 * column (right of its name too, and between items), while it looks only
 * as wide as its round mark.
 * - `side`: down the left column; names only when it is wide.
 * - `bar`: across the foot of a phone, icons only.
 */
export function NewMenu({ layout }: { layout: 'side' | 'bar' }) {
  const pathname = useRouterState({
    select: (state) => state.location.pathname,
  })
  const side = layout === 'side'
  return (
    <nav
      aria-label={say('menu')}
      className={cn(side ? 'flex flex-col items-stretch' : 'flex')}
    >
      {newMenuItems.map(({ to, name, icon: Icon }) => {
        const open = isMenuItemOpen(to, pathname)
        const label = say(`menu.${name}`)
        return (
          <Link
            key={to}
            to={to}
            aria-label={side ? undefined : label}
            aria-current={open ? 'page' : undefined}
            // The router marks the page shown by itself: as `open` says.
            activeOptions={{ exact: to === '/new' }}
            className={cn(
              'group flex items-center focus-visible:outline-none',
              side
                ? 'justify-center py-0.5 xl:justify-start'
                : 'h-14 flex-1 justify-center',
            )}
          >
            <span
              className={cn(
                'flex items-center gap-3.5 rounded-full group-hover:bg-n-surface group-focus-visible:outline-2 group-focus-visible:outline-n-accent',
                side ? 'p-3 xl:pr-6' : 'p-2.5',
              )}
            >
              <Icon
                aria-hidden="true"
                strokeWidth={open ? 2.6 : 1.8}
                className="size-[26px] shrink-0"
              />
              {/* The narrow column shows the icon alone; its name is read. */}
              {side && (
                <span
                  className={cn(
                    'sr-only text-n-xl xl:not-sr-only',
                    open && 'font-bold',
                  )}
                >
                  {label}
                </span>
              )}
            </span>
          </Link>
        )
      })}
    </nav>
  )
}
