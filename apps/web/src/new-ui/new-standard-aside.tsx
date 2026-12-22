import { Link } from '@tanstack/react-router'

import { SourceLinks } from '#/components/source-links'

import { textOf } from '#/lib/text/text'
import newHomeText from '#/text/new-home.gen'

const say = textOf(newHomeText)

/**
 * The usual right column: what the page puts at its top (the home's
 * clock), the way back to the current pages, and at the foot where the
 * code comes from (what the footer shows on the current pages).
 */
export function NewStandardAside({ children }: { children?: React.ReactNode }) {
  return (
    <div className="flex h-full flex-col justify-between py-3">
      <div className="flex flex-col gap-4">
        {children}
        <Link
          to="/"
          className="self-start text-n-sm text-n-muted hover:text-n-ink hover:underline"
        >
          {say('back')}
        </Link>
      </div>
      <SourceLinks className="text-n-xs text-n-muted [&_a:hover]:text-n-ink" />
    </div>
  )
}
