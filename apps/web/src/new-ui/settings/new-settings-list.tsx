import { Link } from '@tanstack/react-router'
import { ChevronRight } from 'lucide-react'

import { cn } from '#/lib/utils'
import { newSettingsItems } from './new-settings-items'
import type { NewSettingsItemName } from './new-settings-items'

import { textOf } from '#/lib/text/text'
import newSettingsText from '#/text/new-settings.gen'

const say = textOf(newSettingsText)

/**
 * The settings, as Twitter's: each a row with what it holds, opening it
 * (on the right when there is room); the open one marked.
 */
export function NewSettingsList({ open }: { open?: NewSettingsItemName }) {
  return (
    <ul aria-label={say('list')}>
      {newSettingsItems.map(({ name, to }) => (
        <li key={name}>
          <Link
            to={to}
            aria-current={name === open ? 'page' : undefined}
            className={cn(
              'flex items-center justify-between gap-4 border-r-2 px-4 py-3 hover:bg-n-surface focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-n-accent',
              name === open
                ? 'border-n-accent bg-n-surface'
                : 'border-transparent',
            )}
          >
            <span className="min-w-0">
              <span className="block">{say(name)}</span>
              <span className="block text-n-xs text-n-muted">
                {say(`${name}.about`)}
              </span>
            </span>
            <ChevronRight aria-hidden="true" className="size-5 text-n-muted" />
          </Link>
        </li>
      ))}
    </ul>
  )
}
