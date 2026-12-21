import { useCallback } from 'react'
import type { Store } from '@shizuku86/e2ee'

import { useSealedSpace } from '../sealed-space/use-sealed-space'
import { quotesRoute } from './quotes-route'
import { createSealedQuotes } from './sealed-quotes'

// The 名言集 quotes, kept encrypted and opened with the user's keys.

export function SealedQuotesProvider({
  children,
}: {
  children: React.ReactNode
}) {
  const build = useCallback(
    (store: Store, audienceId: string) =>
      createSealedQuotes({ store, audienceId }),
    [],
  )
  useSealedSpace({ space: 'quotes', route: quotesRoute, build })
  return children
}
