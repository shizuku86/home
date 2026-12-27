import { useCallback } from 'react'
import type { Store } from '@shizuku86/e2ee'

import { foodRoute } from './food'
import { apiFoodInbox } from './food/food-inbox-api'
import { sealedBlobs } from './photos/sealed-blobs'
import { usePhotoCipher } from './photos/use-photo-cipher'
import { createSealedFood } from './sealed-food'
import { useSealedSpace } from './sealed-space/use-sealed-space'

// The meal and cooking records, kept encrypted (docs/e2ee-design.md
// stage 7) and opened with the user's keys; their photos too.

export function SealedFoodProvider({
  children,
}: {
  children: React.ReactNode
}) {
  const cipher = usePhotoCipher()
  const build = useCallback(
    (store: Store, audienceId: string, user: string) =>
      cipher &&
      createSealedFood({
        store: store,
        audienceId,
        cipher,
        blobs: sealedBlobs(user),
        inbox: apiFoodInbox(user, store.openSealed),
      }),
    [cipher],
  )
  useSealedSpace({ space: 'food', route: foodRoute, build })
  return children
}
