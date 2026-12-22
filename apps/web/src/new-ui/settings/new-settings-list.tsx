import { Link } from '@tanstack/react-router'
import { ChevronRight } from 'lucide-react'

import { textOf } from '#/lib/text/text'
import newSettingsText from '#/text/new-settings.gen'

const say = textOf(newSettingsText)

/** The settings, as Twitter's: each a row with what it holds, opening its page. */
export function NewSettingsList() {
  return (
    <ul>
      <li>
        <Link
          to="/new/settings/accessibility"
          className="flex items-center justify-between gap-4 px-4 py-3 hover:bg-n-surface focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-n-accent"
        >
          <span className="min-w-0">
            <span className="block">{say('accessibility')}</span>
            <span className="block text-n-xs text-n-muted">
              {say('accessibility.about')}
            </span>
          </span>
          <ChevronRight aria-hidden="true" className="size-5 text-n-muted" />
        </Link>
      </li>
    </ul>
  )
}
