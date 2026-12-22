import { createContext, useContext } from 'react'

import type { useActingAccount } from '#/lib/acting-account'

export type NewAccount = ReturnType<typeof useActingAccount>

/**
 * The account the new UI acts as: the frame's one choice, so the capsule
 * and the page always agree (switching on ⋯ changes the page at once).
 */
export const NewAccountContext = createContext<NewAccount | undefined>(
  undefined,
)

/** The frame's account, for what the frame shows. */
export function useNewAccount() {
  const account = useContext(NewAccountContext)
  if (!account) throw new Error('useNewAccount is used outside NewFrame')
  return account
}
