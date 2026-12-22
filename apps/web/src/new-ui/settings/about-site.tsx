import { SourceLinks } from '#/components/source-links'

import { textOf } from '#/lib/text/text'
import newSettingsText from '#/text/new-settings.gen'

const say = textOf(newSettingsText)

/** Where the site's code comes from, as the current pages' footer shows. */
export function AboutSite() {
  return (
    <div className="px-4 py-4">
      <p className="leading-[1.8]">{say('about.lead')}</p>
      <SourceLinks className="mt-4 flex-col gap-y-3 text-n-body [&_a]:text-n-accent [&_a]:no-underline [&_a:hover]:underline" />
    </div>
  )
}
