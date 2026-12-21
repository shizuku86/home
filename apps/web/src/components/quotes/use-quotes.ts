import { useSpaceRecords } from '#/components/records/use-space-records'
import { quotesRoute } from '#/lib/quotes/quotes-route'
import type { SealedQuotes } from '#/lib/quotes/sealed-quotes'

const pick = (engine: SealedQuotes) => engine
const load = (quotes: SealedQuotes) => quotes.list()

/** The quotes of the records open now, and the changes to them. */
export function useQuotes() {
  const { data, ...rest } = useSpaceRecords({ route: quotesRoute, pick, load })
  return { quotes: data, ...rest }
}
