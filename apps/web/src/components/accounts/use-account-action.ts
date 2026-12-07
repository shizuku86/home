import { useState } from 'react'

import { errorText } from '#/lib/error-text'

/** Runs `action`, keeping the window open (and shut to closing) meanwhile. */
export function useAccountAction(onDone: () => void) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string>()
  const run = async (action: () => Promise<void>) => {
    setBusy(true)
    setError(undefined)
    try {
      await action()
      onDone()
    } catch (cause) {
      setError(errorText(cause))
    }
    setBusy(false)
  }
  return { busy, error, run, reset: () => setError(undefined) }
}
