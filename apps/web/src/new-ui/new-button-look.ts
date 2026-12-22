import { cn } from '#/lib/utils'

const looks = {
  primary: 'bg-n-ink text-n-bg hover:opacity-85',
  secondary: 'border border-n-line hover:bg-n-surface',
}

export type NewButtonLook = keyof typeof looks

/**
 * The new UI's button look, for a button or a link that looks like one:
 * round ends, one look per role.
 */
export function newButtonLook(look: NewButtonLook, className?: string) {
  return cn(
    'inline-flex h-10 items-center justify-center rounded-full px-5 text-n-body font-bold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-n-accent disabled:opacity-50',
    looks[look],
    className,
  )
}
