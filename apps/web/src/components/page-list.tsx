import { Link } from '@tanstack/react-router'
import { ChevronRight } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'

/** The pages under a section (設定, 健康), one row each. */
export function PageList({
  pages,
}: {
  pages: readonly {
    to: string
    label: string
    description: string
    icon: LucideIcon
  }[]
}) {
  return (
    <ul className="mt-8 grid gap-2">
      {pages.map(({ to, label, description, icon: Icon }) => (
        <li key={to}>
          <Link
            className="flex min-h-16 items-center gap-4 rounded-2xl border px-5 py-3 hover:bg-accent focus-visible:outline-2 focus-visible:outline-ring"
            to={to}
          >
            <Icon aria-hidden="true" className="size-5 shrink-0" />
            <span className="min-w-0 flex-1">
              <span className="block font-medium">{label}</span>
              <span className="block text-sm text-muted-foreground">
                {description}
              </span>
            </span>
            <ChevronRight
              aria-hidden="true"
              className="size-4 text-muted-foreground"
            />
          </Link>
        </li>
      ))}
    </ul>
  )
}
