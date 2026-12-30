import { Link } from '@tanstack/react-router'
import {
  BedDouble,
  BookOpen,
  ChevronRight,
  Footprints,
  Scale,
  Sparkles,
  Utensils,
} from 'lucide-react'

import { cn } from '#/lib/utils'

import { textOf } from '#/lib/text/text'
import newLifeRecordsText from '#/text/new-life-records.gen'

const say = textOf(newLifeRecordsText)

/** The records' own pages, each opened from here. */
const records = [
  { to: '/life/weight', name: 'weight', icon: Scale },
  { to: '/life/sleep', name: 'sleep', icon: BedDouble },
  { to: '/life/meals', name: 'meals', icon: Utensils },
  { to: '/life/walk', name: 'walk', icon: Footprints },
  { to: '/life/reading', name: 'reading', icon: BookOpen },
  { to: '/life/cleaning', name: 'cleaning', icon: Sparkles },
] as const

/**
 * 記録: the way from 生活 to each record's own page (体重, 睡眠, 食事, 散歩, 読書, 掃除), at the top of its right column; under the day where there is
 * no right column.
 */
export function LifeRecordsNav({ className }: { className?: string }) {
  return (
    <nav
      aria-label={say('records')}
      className={cn('rounded-2xl border border-n-line', className)}
    >
      <h2 className="px-4 pt-3 pb-1 text-n-xl font-extrabold">
        {say('records')}
      </h2>
      <ul>
        {records.map(({ to, name, icon: Icon }) => (
          <li key={to}>
            <Link
              to={to}
              className="flex items-center gap-3 px-4 py-3 hover:bg-n-surface focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-n-accent"
            >
              <Icon aria-hidden="true" className="size-5 text-n-muted" />
              <span className="min-w-0 flex-1">
                <span className="block font-bold">{say(name)}</span>
                <span className="block text-n-xs text-n-muted">
                  {say(`${name}.about`)}
                </span>
              </span>
              <ChevronRight
                aria-hidden="true"
                className="size-5 text-n-muted"
              />
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  )
}
