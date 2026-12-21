import { useSpaceRecords } from '#/components/records/use-space-records'
import { monologueRoute } from '#/lib/monologue/monologue-route'
import type { SealedMonologue } from '#/lib/monologue/sealed-monologue'

const pick = (engine: SealedMonologue) => engine
const load = (monologue: SealedMonologue) => monologue.list()

/** The posts of the records open now, and the changes to them. */
export function useMonologue() {
  const { data, ...rest } = useSpaceRecords({
    route: monologueRoute,
    pick,
    load,
  })
  return { posts: data, ...rest }
}
