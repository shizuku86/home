import { cn } from '#/lib/utils'
import type { newPurchaseTotal } from '#/lib/book-list/totals'

import { textOf } from '#/lib/text/text'
import bookListText from '#/text/book-list.gen'

const say = textOf(bookListText)
const yen = new Intl.NumberFormat('ja-JP')

type Total = ReturnType<typeof newPurchaseTotal>

/** How many books are shown, the conditions, and what the new ones cost. */
export function ListSummary({
  bookCount,
  shownCount,
  entryCount,
  grouped,
  conditions,
  shared,
  total,
  shownTotal,
  onClear,
  onShowUnpriced,
}: {
  bookCount: number
  shownCount: number
  /** Entries after series are put together. */
  entryCount: number
  grouped: boolean | undefined
  conditions: string[]
  shared: boolean
  total: Total
  shownTotal: Total | null
  onClear: () => void
  onShowUnpriced: () => void
}) {
  const filtered = conditions.length > 0
  return (
    <section
      aria-label={say('list-summary.aria-label')}
      className="mt-4 rounded-xl bg-muted/50 px-4 py-3"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <p className="text-sm font-medium" role="status">
          {filtered
            ? say('list-summary.p', { bookCount, shownCount })
            : say('list-summary.p-2', { bookCount })}
          {grouped && entryCount < shownCount && (
            <span className="font-normal text-muted-foreground">
              {say('list-summary.span', { entryCount })}
            </span>
          )}
        </p>
        {/* Kept in place while hidden, so a second press finds nothing. */}
        <button
          className={cn(
            'text-xs underline underline-offset-4',
            !filtered && 'invisible',
          )}
          type="button"
          onClick={onClear}
        >
          {say('list-summary.button')}
        </button>
      </div>
      {filtered && (
        <p
          className="mt-1 text-xs text-muted-foreground [overflow-wrap:anywhere]"
          data-testid="filter-conditions"
        >
          {say('list-summary.p-3', { join: conditions.join('　') })}
        </p>
      )}
      {!shared && (
        <p
          className="mt-1 text-xs text-muted-foreground"
          data-testid="purchase-total"
        >
          {say('list-summary.p-4')}{' '}
          <span className="font-semibold text-foreground tabular-nums">
            {say('list-summary.span-2', { format: yen.format(total.total) })}
          </span>
          {say('list-summary.p-5', { copies: total.copies })}
          {shownTotal && (
            <>
              {say('list-summary.p-6')}{' '}
              <span className="font-semibold text-foreground tabular-nums">
                {say('list-summary.span-2', {
                  format: yen.format(shownTotal.total),
                })}
              </span>
              {say('list-summary.p-5', { copies: shownTotal.copies })}
            </>
          )}
          {total.unknown > 0 &&
            say('list-summary.p-7', { unknown: total.unknown })}
          {total.unpriced > 0 && (
            <button
              className="ml-2 underline underline-offset-4"
              type="button"
              onClick={onShowUnpriced}
            >
              {say('list-summary.button-2', { unpriced: total.unpriced })}
            </button>
          )}
        </p>
      )}
    </section>
  )
}
