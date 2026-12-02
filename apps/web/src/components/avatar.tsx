import { useState } from 'react'

import { cn } from '#/lib/utils'

/** A person's icon, or the first letter of their name in a circle. */
export function Avatar({
  name,
  url,
  className,
}: {
  name: string
  url: string | null | undefined
  className?: string
}) {
  const [failed, setFailed] = useState<string>()
  const shown = url && failed !== url ? url : null
  return (
    <span
      aria-hidden="true"
      className={cn(
        'inline-flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-full bg-muted text-sm font-semibold text-muted-foreground',
        className,
      )}
    >
      {shown ? (
        <img
          alt=""
          className="size-full object-cover"
          src={shown}
          onError={() => setFailed(shown)}
        />
      ) : (
        ([...name.trim()][0]?.toUpperCase() ?? '?')
      )}
    </span>
  )
}
