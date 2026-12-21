import { useCallback } from 'react'
import type { Store } from '@shizuku86/e2ee'

import { usePhotoCipher } from '../photos/use-photo-cipher'
import { sealedBlobs } from '../photos/sealed-blobs'
import { useSealedSpace } from '../sealed-space/use-sealed-space'
import { monologueRoute } from './monologue-route'
import { createSealedMonologue } from './sealed-monologue'

// The ひとりごと posts, kept encrypted and opened with the user's keys;
// their photos too.

export function SealedMonologueProvider({
  children,
}: {
  children: React.ReactNode
}) {
  const cipher = usePhotoCipher()
  const build = useCallback(
    (store: Store, audienceId: string, user: string) =>
      cipher &&
      createSealedMonologue({
        store,
        audienceId,
        cipher,
        blobs: sealedBlobs(user),
      }),
    [cipher],
  )
  useSealedSpace({ space: 'monologue', route: monologueRoute, build })
  return children
}
