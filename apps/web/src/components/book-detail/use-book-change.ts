import { useCallback, useState } from 'react'

/**
 * One change to a book from a section of its page: while it is saved the
 * section is disabled, and a failure is said there.
 */
export function useBookChange() {
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string>()

  /** Runs the change; true when it went through. */
  async function run(
    change: () => Promise<void>,
    failed: (cause: unknown) => string,
  ) {
    setSaving(true)
    setError(undefined)
    try {
      await change()
      return true
    } catch (cause) {
      setError(failed(cause))
      return false
    } finally {
      setSaving(false)
    }
  }

  const clearError = useCallback(() => setError(undefined), [])

  return { saving, error, run, clearError }
}
