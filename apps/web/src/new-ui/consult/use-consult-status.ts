import { useCallback, useEffect, useState } from 'react'

import { authClient } from '#/lib/auth-client'
import { readConsultStatus } from '#/lib/consult/consult-api'
import type { ConsultStatus } from '#/lib/consult/consult-api'

/** The AI services set up and the questions left, of the signed-in user. */
export function useConsultStatus() {
  const user = authClient.useSession().data?.user.id
  const [read, setRead] = useState<{
    user: string
    status: ConsultStatus | 'failed'
  }>()
  const reload = useCallback(async () => {
    if (!user) return
    const status = await readConsultStatus().catch(() => 'failed' as const)
    // What was read before stays when reading it again fails.
    setRead((now) =>
      status === 'failed' && now?.user === user ? now : { user, status },
    )
  }, [user])
  useEffect(() => {
    void reload()
  }, [reload])
  return {
    user,
    status: read?.user === user ? read?.status : undefined,
    reload,
  }
}
