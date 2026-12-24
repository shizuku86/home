import { Link } from '@tanstack/react-router'

import { SourceLinks } from '#/components/source-links'
import { newButtonLook } from '../new-button-look'

import { textOf } from '#/lib/text/text'
import newSettingsText from '#/text/new-settings.gen'

const say = textOf(newSettingsText)

/**
 * Where the site's code comes from, as the old pages' footer shows, and
 * the way to the old UI, kept under /old.
 */
export function AboutSite() {
  return (
    <div className="px-4 py-4">
      <p className="leading-[1.8]">{say('about.lead')}</p>
      <SourceLinks className="mt-4 flex-col gap-y-3 text-n-body [&_a]:text-n-accent [&_a]:no-underline [&_a:hover]:underline" />
      <div className="mt-6 border-t border-n-line pt-4">
        <p className="text-n-sm text-n-muted">{say('about.old-lead')}</p>
        <Link
          to="/old"
          className={newButtonLook('secondary', 'mt-3 h-9 px-4 text-n-sm')}
        >
          {say('about.old')}
        </Link>
      </div>
    </div>
  )
}
