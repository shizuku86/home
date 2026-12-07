import { useId } from 'react'
import type { BookListView } from '#/lib/book-list/book-list-view'
import { RatingBound } from '#/components/book-list/rating-bound'

/** A score range (each end optional) and whether to keep unrated books. */
export function RatingFilter({
  view,
  onChange,
}: {
  view: BookListView
  onChange: (patch: Partial<BookListView>) => void
}) {
  const id = useId()
  return (
    <fieldset className="min-w-0">
      <legend className="text-xs font-medium text-muted-foreground">
        評価
      </legend>
      <div className="mt-2 flex flex-wrap items-center gap-2 text-sm">
        <RatingBound
          id={`${id}-min`}
          label="最低"
          placeholder="1.0"
          value={view.ratingMin}
          onChange={(ratingMin) => onChange({ ratingMin })}
        />
        <span aria-hidden="true">〜</span>
        <RatingBound
          id={`${id}-max`}
          label="最高"
          placeholder="5.0"
          value={view.ratingMax}
          onChange={(ratingMax) => onChange({ ratingMax })}
        />
      </div>
      <label className="mt-2 inline-flex min-h-8 items-center gap-2 text-sm">
        <input
          checked={!!view.unrated}
          className="size-4 accent-current"
          type="checkbox"
          onChange={(event) =>
            onChange({ unrated: event.target.checked || undefined })
          }
        />
        未評価の本
      </label>
    </fieldset>
  )
}
