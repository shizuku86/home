import { cn } from '#/lib/utils'

/** A refusal or failure to show where it happened, when there is one. */
export function FormAlert({
  message,
  className,
}: {
  message?: string
  /** Its place and size, such as `mt-2 text-xs`; text-sm by default. */
  className?: string
}) {
  return message ? (
    <p role="alert" className={cn('text-sm text-destructive', className)}>
      {message}
    </p>
  ) : null
}
