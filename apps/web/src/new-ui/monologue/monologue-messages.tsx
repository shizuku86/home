/** What the last change said: an error, or that it was done. */
export function MonologueMessages({
  error,
  notice,
  link,
}: {
  error: string
  notice?: string
  /** After the notice: where what was done can be seen. */
  link?: React.ReactNode
}) {
  if (error)
    return (
      <p
        role="alert"
        className="border-b border-n-line px-4 py-3 text-n-sm text-n-danger"
      >
        {error}
      </p>
    )
  if (notice)
    return (
      <p
        role="status"
        className="border-b border-n-line px-4 py-3 text-n-sm text-n-muted"
      >
        {notice} {link}
      </p>
    )
  return null
}
