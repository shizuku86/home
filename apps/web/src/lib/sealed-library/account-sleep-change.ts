import type { VaultContents } from '../keys/keyring-types'

/**
 * The vault change that sets whether an added account's followers see the
 * sleep records; nothing to write for an account the vault does not have
 * or a choice already so.
 */
export function accountSleepChange(persona: string, value: boolean) {
  return (current: VaultContents) => {
    const personas = current.personas as
      Record<string, { sleepShared?: boolean }> | undefined
    const entry = personas?.[persona]
    if (!entry || (entry.sleepShared === true) === value) return undefined
    return {
      ...current,
      personas: {
        ...personas,
        [persona]: { ...entry, sleepShared: value },
      },
    }
  }
}
