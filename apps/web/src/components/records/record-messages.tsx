/** What the last change of a list said: an error, or that it was done. */
export function RecordMessages({
  error,
  notice,
}: {
  error: string
  notice: string
}) {
  return (
    <>
      {error && (
        <p
          role="alert"
          className="mt-4 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800"
        >
          {error}
        </p>
      )}
      {notice && (
        <p role="status" className="mt-4 rounded-xl border p-4 text-sm">
          {notice}
        </p>
      )}
    </>
  )
}
