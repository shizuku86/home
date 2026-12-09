import type { ListedBook } from '#/lib/library-cache'
import { Link } from '@tanstack/react-router'
import { encodeBookId } from '../../../../shared/book-url-id'
import { formatAuthors } from '#/components/author-input'
import { BookCover } from '#/components/book-cover'
import { RatingSummaryView } from '#/components/rating'
import { cn } from '#/lib/utils'
import { volumeRange } from '../../../../shared/series-groups'
import type { SeriesGroup } from '../../../../shared/series-groups'
import { SelectBox } from '#/components/book-list/select-box'
import type { Selection } from '#/components/book-list/selection'
import { useShared } from '#/components/book-list/shared-shelf'
import { StatusSummary } from '#/components/book-list/status-summary'

/** One card for a whole series, shown by its lowest volume's cover. */
export function SeriesCard({
  group,
  selection,
  onExpand,
}: {
  group: SeriesGroup<ListedBook>
  selection: Selection
  onExpand: (seriesName: string) => void
}) {
  const shared = useShared()
  const [first] = group.books
  const range = volumeRange(group.books)
  const ids = group.books.map((book) => book.id)
  return (
    <article
      // The series button covers the card and opens its volumes; the link
      // to the first volume sits above it.
      className={cn(
        'group/item relative flex min-w-0 gap-4 rounded-2xl border bg-muted/20 p-4 transition-colors hover:bg-muted/40',
        selection.state(ids) === 'all' && 'border-primary bg-primary/5',
      )}
      data-testid="series-card"
    >
      <SelectBox
        ids={ids}
        label={`${group.seriesName}の${group.books.length}冊を選択`}
        selection={selection}
      />
      {/* A second cover behind the first shows the card holds several books. */}
      <div className="relative h-28 w-20 shrink-0">
        <div className="absolute inset-0 translate-x-1.5 -translate-y-1.5 rounded-md border bg-muted" />
        <div className="absolute inset-0 overflow-hidden rounded-md border bg-muted">
          <BookCover book={first} />
        </div>
      </div>
      <div className="min-w-0 flex-1">
        <h3 className="font-semibold leading-snug [overflow-wrap:anywhere]">
          <button
            className="text-left after:absolute after:inset-0 after:rounded-2xl focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-ring"
            type="button"
            onClick={() => onExpand(group.seriesName)}
          >
            {group.seriesName}
          </button>
        </h3>
        <p className="mt-1 text-xs text-muted-foreground">
          {group.books.length}冊{range ? `（${range}）` : ''}
        </p>
        <p className="mt-1 truncate text-sm text-muted-foreground">
          {formatAuthors(first.authors) || '著者未登録'}
        </p>
        <RatingSummaryView className="mt-1.5" summary={group.rating} />
        <div className="mt-2 flex flex-wrap items-center gap-1">
          <StatusSummary books={group.books} />
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <span
            aria-hidden="true"
            className="inline-flex min-h-9 items-center rounded-lg border bg-background px-3 text-sm font-medium"
          >
            {group.books.length}冊を表示
          </span>
          {!shared && (
            <Link
              className="relative z-10 inline-flex min-h-9 items-center px-1 text-sm text-muted-foreground underline underline-offset-4 hover:text-foreground"
              to="/library/$bookId"
              params={{ bookId: encodeBookId(first.id) }}
            >
              {first.magazine
                ? (first.volumeNumber ?? '最初の号')
                : first.volumeNumber
                  ? `${first.volumeNumber}巻`
                  : '最初の巻'}
              の詳細
            </Link>
          )}
        </div>
      </div>
    </article>
  )
}
