import { cn } from '#/lib/utils'
import type { newPurchaseTotal } from '#/lib/book-list/totals'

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
      aria-label="一覧の概要"
      className="mt-4 rounded-xl bg-muted/50 px-4 py-3"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <p className="text-sm font-medium" role="status">
          {filtered
            ? `${bookCount}冊中 ${shownCount}冊が該当`
            : `全${bookCount}冊`}
          {grouped && entryCount < shownCount && (
            <span className="font-normal text-muted-foreground">
              （シリーズをまとめて{entryCount}件）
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
          条件をすべて解除
        </button>
      </div>
      {filtered && (
        <p
          className="mt-1 text-xs text-muted-foreground [overflow-wrap:anywhere]"
          data-testid="filter-conditions"
        >
          絞り込み中：{conditions.join('　')}
        </p>
      )}
      {!shared && (
        <p
          className="mt-1 text-xs text-muted-foreground"
          data-testid="purchase-total"
        >
          新品で買った本の合計{' '}
          <span className="font-semibold text-foreground tabular-nums">
            {yen.format(total.total)}円
          </span>
          （{total.copies}冊）
          {shownTotal && (
            <>
              ・該当分{' '}
              <span className="font-semibold text-foreground tabular-nums">
                {yen.format(shownTotal.total)}円
              </span>
              （{shownTotal.copies}冊）
            </>
          )}
          {total.unknown > 0 && `・価格不明の${total.unknown}冊は含みません`}
          {total.unpriced > 0 && (
            <button
              className="ml-2 underline underline-offset-4"
              type="button"
              onClick={onShowUnpriced}
            >
              価格が未入力の新品{total.unpriced}冊を表示
            </button>
          )}
        </p>
      )}
    </section>
  )
}
