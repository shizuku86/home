import type { ShelfBook } from '#/lib/shelf'
import { readingStatusLabels } from '../../../shared/book-classification'

// The shelf may come from a newer app: an unknown status shows nothing.
const statusLabels: Partial<Record<string, string>> = readingStatusLabels

/** A shelf as followers see it (docs/e2ee-design.md 4.9). */
export function ShelfGrid({ books }: { books: ShelfBook[] }) {
  return (
    <ul className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
      {books.map((book, index) => (
        <li key={index} data-testid="shelf-book" className="min-w-0">
          <div className="aspect-[2/3] overflow-hidden rounded-lg border bg-muted">
            {book.coverImageUrl && (
              <img
                src={book.coverImageUrl}
                alt=""
                loading="lazy"
                referrerPolicy="no-referrer"
                className="size-full object-cover"
              />
            )}
          </div>
          <p className="mt-2 line-clamp-2 text-sm font-medium">
            {book.title}
            {book.volumeNumber && !book.title.includes(book.volumeNumber)
              ? ` ${book.volumeNumber}`
              : ''}
          </p>
          <p className="truncate text-xs text-muted-foreground">
            {book.authors.join('、')}
          </p>
          <p className="text-xs text-muted-foreground">
            {statusLabels[book.readingStatus] ?? ''}
            {book.rating !== null && ` ・ ★${book.rating}`}
          </p>
        </li>
      ))}
    </ul>
  )
}
