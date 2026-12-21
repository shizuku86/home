import { LoaderCircle } from 'lucide-react'

import { cn } from '#/lib/utils'

import { textOf } from '#/lib/text/text'
import appText from '#/text/app.gen'

const say = textOf(appText)
/**
 * Something is on its way: a turning circle beside what is awaited, so
 * waiting never looks like a page that has stopped. The circle stands still
 * for people who ask for less motion.
 */
export function Loading({
  label = say('loading.text'),
  className,
}: {
  label?: string
  className?: string
}) {
  return (
    <p
      className={cn(
        'flex items-center gap-2 text-sm text-muted-foreground',
        className,
      )}
      role="status"
    >
      <LoaderCircle
        aria-hidden="true"
        className="size-4 shrink-0 animate-spin motion-reduce:animate-none"
      />
      {label}
    </p>
  )
}

/** A whole page waiting: the circle in the middle of the content area. */
export function PageLoading({
  label = say('loading.text'),
}: {
  label?: string
}) {
  return (
    <main className="flex min-h-[50vh] items-center justify-center p-6">
      <Loading label={label} />
    </main>
  )
}
