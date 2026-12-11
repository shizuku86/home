import { useCallback, useMemo } from 'react'

import { useKeyring } from '#/lib/keys/keyring-context'
import { clockChange, clockOf } from './clock-data'
import type { ClockData, ClockVault } from './clock-data'

/** The clock kept in the vault while the keys are open, and changing it. */
export function useClockData() {
  const keyring = useKeyring()
  const vault = keyring.vault as ClockVault | undefined
  const clock = useMemo(() => clockOf(vault), [vault])
  const { updateVault } = keyring
  const change = useCallback(
    async (step: (clock: ClockData) => ClockData | undefined) => {
      await updateVault(clockChange(step))
    },
    [updateVault],
  )
  /** Reads the newest from the server: changes made on other devices. */
  const reread = useCallback(async () => {
    await updateVault(() => undefined)
  }, [updateVault])
  return {
    open: keyring.status === 'unlocked',
    user: keyring.authUserId,
    clock,
    change,
    reread,
  }
}
