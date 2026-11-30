import { LoaderCircle } from 'lucide-react'

import { cn } from '#/lib/utils'

/**
 * Something is on its way: a turning circle beside what is awaited, so
 * waiting never looks like a page that has stopped. The circle stands still
 * for people who ask for less motion.
 */
export function Loading({
  label = '読み込み中…',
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
export function PageLoading({ label = '読み込み中…' }: { label?: string }) {
  return (
    <main className="flex min-h-[50vh] items-center justify-center p-6">
      <Loading label={label} />
    </main>
  )
}
