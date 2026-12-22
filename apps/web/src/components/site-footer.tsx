import { useRouterState } from '@tanstack/react-router'

import { SourceLinks } from '#/components/source-links'
import { inNewUi } from '#/new-ui/new-ui-paths'

// Every page shows where its code comes from. The new UI (試作) has no
// footer: its right column shows the same links (docs/new-ui.md).
export function SiteFooter() {
  const pathname = useRouterState({
    select: (state) => state.location.pathname,
  })
  if (inNewUi(pathname)) return null
  return (
    <footer className="border-t px-5 py-4 text-xs text-muted-foreground">
      <SourceLinks />
    </footer>
  )
}
