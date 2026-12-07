/** The outcome of an action: done, or refused (an alert). */
export interface Notice {
  error?: boolean
  text: string
}

/** Whole class names, so Tailwind finds them. */
const sizes = { sm: 'text-sm', xs: 'text-xs' }

/** A `Notice` under a form: announced, and red when it is an error. */
export function StatusMessage({
  message,
  size = 'sm',
}: {
  message: Notice | undefined
  size?: 'sm' | 'xs'
}) {
  if (!message) return null
  return (
    <p
      className={`${sizes[size]} ${message.error ? 'text-destructive' : 'text-muted-foreground'}`}
      role={message.error ? 'alert' : 'status'}
    >
      {message.text}
    </p>
  )
}
