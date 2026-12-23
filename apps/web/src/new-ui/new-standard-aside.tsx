import { SourceLinks } from '#/components/source-links'

/**
 * The usual right column: what the page puts at its top (the home's
 * clock), and at the foot where the code comes from (what the footer shows on the current pages).
 */
export function NewStandardAside({ children }: { children?: React.ReactNode }) {
  return (
    <div className="flex h-full flex-col justify-between py-3">
      <div className="flex flex-col gap-4">{children}</div>
      <SourceLinks className="text-n-xs text-n-muted [&_a:hover]:text-n-ink" />
    </div>
  )
}
