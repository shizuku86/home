import { useCallback, useEffect, useState } from 'react'
import type { Store } from '@shizuku86/e2ee'

import { loadCrypto } from './crypto'
import { foodRoute } from './food'
import { foodBlobs } from './food-blobs'
import { photoCipher } from './food/photo-cipher'
import type { PhotoCipher } from './food/food-types'
import { createSealedFood } from './sealed-food'
import { useSealedSpace } from './sealed-space/use-sealed-space'

// The meal and cooking records, kept encrypted (docs/e2ee-design.md
// stage 7) and opened with the user's keys; their photos too.

export function SealedFoodProvider({
  children,
}: {
  children: React.ReactNode
}) {
  const [cipher, setCipher] = useState<PhotoCipher>()
  useEffect(() => {
    let current = true
    void loadCrypto().then(({ sodium }) => {
      if (current) setCipher(photoCipher(sodium))
    })
    return () => {
      current = false
    }
  }, [])
  const build = useCallback(
    (store: Store, audienceId: string, user: string) =>
      cipher &&
      createSealedFood({
        store: store,
        audienceId,
        cipher,
        blobs: foodBlobs(user),
      }),
    [cipher],
  )
  useSealedSpace({ space: 'food', route: foodRoute, build })
  return children
}
