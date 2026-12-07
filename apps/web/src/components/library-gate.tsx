import { SpaceGate } from '#/components/space-gate'
import { libraryRoute } from '#/lib/library-route'

/** The library pages, shown once the library is open. */
export function LibraryGate({ children }: { children: React.ReactNode }) {
  return (
    <SpaceGate route={libraryRoute} title="蔵書" opening="蔵書を開いています…">
      {children}
    </SpaceGate>
  )
}
