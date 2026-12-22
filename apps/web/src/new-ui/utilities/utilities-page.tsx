import { Link } from '@tanstack/react-router'
import { ChevronRight } from 'lucide-react'

import { cn } from '#/lib/utils'
import { NewFrame } from '../new-frame'
import { useRightColumn } from '../use-right-column'
import { utilities } from './utilities'
import type { Utility } from './utilities'

import { textOf } from '#/lib/text/text'
import newUtilitiesText from '#/text/new-utilities.gen'

const say = textOf(newUtilitiesText)

/**
 * The small tools, laid out as the settings are: the list in the middle
 * and the tool open on the right. Narrower, the middle shows the tool open
 * (← back to the list) or else the list.
 */
export function UtilitiesPage({ open }: { open?: Utility }) {
  const right = useRightColumn()
  const title = say('title')
  const alone = open && !right
  return (
    <NewFrame
      split
      back={open ? '/new/utilities' : undefined}
      title={alone ? say(open.name) : title}
      aside={
        open ? (
          <section aria-labelledby="utility-open">
            <h2
              id="utility-open"
              className="sticky top-0 z-10 flex h-14 items-center border-b border-n-line bg-n-bg/90 px-4 text-n-xl font-bold backdrop-blur"
            >
              {say(open.name)}
            </h2>
            {right && <open.Tool />}
          </section>
        ) : (
          <p className="px-8 py-12 text-center leading-[1.8] text-n-muted">
            {say('choose')}
          </p>
        )
      }
    >
      {alone ? <open.Tool /> : <UtilitiesList open={open} />}
    </NewFrame>
  )
}

function UtilitiesList({ open }: { open?: Utility }) {
  return (
    <ul aria-label={say('list')}>
      {utilities.map(({ name, icon: Icon }) => (
        <li key={name}>
          <Link
            to="/new/utilities/$tool"
            params={{ tool: name }}
            aria-current={name === open?.name ? 'page' : undefined}
            className={cn(
              'flex items-center gap-4 border-r-2 px-4 py-3 hover:bg-n-surface focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-n-accent',
              name === open?.name
                ? 'border-n-accent bg-n-surface'
                : 'border-transparent',
            )}
          >
            <Icon
              aria-hidden="true"
              strokeWidth={1.8}
              className="size-6 shrink-0"
            />
            <span className="min-w-0 flex-1">
              <span className="block">{say(name)}</span>
              <span className="block text-n-xs text-n-muted">
                {say(`${name}.about`)}
              </span>
            </span>
            <ChevronRight
              aria-hidden="true"
              className="size-5 shrink-0 text-n-muted"
            />
          </Link>
        </li>
      ))}
    </ul>
  )
}
