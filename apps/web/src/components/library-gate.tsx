import { SpaceGate } from '#/components/space-gate'
import { libraryRoute } from '#/lib/library-route'

import { textOf } from '#/lib/text/text'
import appText from '#/text/app.gen'

const say = textOf(appText)
/** The library pages, shown once the library is open. */
export function LibraryGate({ children }: { children: React.ReactNode }) {
  return (
    <SpaceGate
      route={libraryRoute}
      title={say('app-navigation.label-3')}
      opening={say('library-gate.opening')}
    >
      {children}
    </SpaceGate>
  )
}
