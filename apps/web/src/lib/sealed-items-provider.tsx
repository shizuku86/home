import { useCallback } from 'react'
import type { Store } from '@shizuku86/e2ee'

import { itemsRoute } from './items-route'
import { createSealedItems } from './sealed-items'
import { useSealedSpace } from './sealed-space/use-sealed-space'

// The items (日用品・食品), kept encrypted (docs/e2ee-design.md stage 8)
// and opened with the user's keys.

export function SealedItemsProvider({
  children,
}: {
  children: React.ReactNode
}) {
  const build = useCallback(
    (store: Store, audienceId: string) =>
      createSealedItems({ store: store, audienceId }),
    [],
  )
  useSealedSpace({ space: 'items', route: itemsRoute, build })
  return children
}
