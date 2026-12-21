import {
  readingStatusLabels,
  readingStatuses,
} from '../../../../shared/book-classification'
import { ReadingStatusBadge } from '#/components/book-classification-inputs'
import { statusCounts } from '#/lib/book-list/totals'
import type { ListedBook } from '#/lib/library-cache'

import { textOf } from '#/lib/text/text'
import bookListText from '#/text/book-list.gen'

const say = textOf(bookListText)
/** `読了 70・積読 2` for the books of a series, or one badge if all agree. */
export function StatusSummary({ books }: { books: ListedBook[] }) {
  const counts = statusCounts(books)
  const present = readingStatuses.filter((status) => counts.has(status))
  if (present.length === 1) return <ReadingStatusBadge status={present[0]} />
  return (
    <span className="text-xs text-muted-foreground tabular-nums">
      {present
        .map((status) => `${readingStatusLabels[status]} ${counts.get(status)}`)
        .join(say('status-summary.join'))}
    </span>
  )
}
