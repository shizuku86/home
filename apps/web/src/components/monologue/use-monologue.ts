import { PhotosUnsent } from '#/components/photos/photo-changes'
import { useSpaceRecords } from '#/components/records/use-space-records'
import { MonologueRefused } from '#/lib/monologue/monologue-errors'
import { monologueRoute } from '#/lib/monologue/monologue-route'
import type { SealedMonologue } from '#/lib/monologue/sealed-monologue'

const pick = (engine: SealedMonologue) => engine
const load = (monologue: SealedMonologue) => monologue.list()
const refusal = (cause: unknown) =>
  cause instanceof MonologueRefused || cause instanceof PhotosUnsent
    ? cause.message
    : undefined

/** The posts of the records open now, and the changes to them. */
export function useMonologue() {
  const { data, ...rest } = useSpaceRecords({
    route: monologueRoute,
    pick,
    load,
    refusal,
  })
  return { posts: data, ...rest }
}
