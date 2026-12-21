import { ExternalLink } from 'lucide-react'
import { bookGenreLabels } from '../../../../shared/book-classification'
import { formatAuthors } from '#/components/author-input'
import { BookCover } from '#/components/book-cover'
import { ReadingStatusBadge } from '#/components/book-classification-inputs'
import { RatingStars } from '#/components/rating'
import { cn } from '#/lib/utils'
import type { ListedBook } from '#/lib/library-cache'
import { BookLink } from '#/components/book-list/book-link'
import { SelectBox } from '#/components/book-list/select-box'
import type { Selection } from '#/components/book-list/selection'
import { useShared } from '#/components/book-list/shared-shelf'

import { textOf } from '#/lib/text/text'
import bookListText from '#/text/book-list.gen'

const say = textOf(bookListText)
export function BookCard({
  book,
  selection,
}: {
  book: ListedBook
  selection: Selection
}) {
  const shared = useShared()
  const amazon = book.amazonProductUrl || book.amazonUrl
  return (
    <article
      // The title link covers the whole card; other links sit above it.
      className={cn(
        'group/item relative flex min-w-0 gap-4 rounded-2xl border p-4 transition-colors hover:bg-muted/40',
        selection.state([book.id]) === 'all' && 'border-primary bg-primary/5',
      )}
    >
      <SelectBox
        ids={[book.id]}
        label={say('book-card.label', { title: book.title })}
        selection={selection}
      />
      <div className="h-28 w-20 shrink-0 overflow-hidden rounded-md bg-muted">
        <BookCover book={book} />
      </div>
      <div className="min-w-0 flex-1">
        <h3 className="font-semibold leading-snug [overflow-wrap:anywhere]">
          <BookLink
            book={book}
            className="after:absolute after:inset-0 after:rounded-2xl focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-ring"
          >
            {book.title}
          </BookLink>
        </h3>
        {(book.seriesName || book.label) && (
          <p className="mt-1 text-xs text-muted-foreground [overflow-wrap:anywhere]">
            {book.seriesName}
            {book.seriesName && book.volumeNumber
              ? ` ${book.volumeNumber}`
              : ''}
            {book.seriesName && book.label ? ' · ' : ''}
            {book.label}
          </p>
        )}
        <p className="mt-1 truncate text-sm text-muted-foreground">
          {formatAuthors(book.authors) || say('book-card.p')}
        </p>
        <p className="mt-2 text-xs text-muted-foreground [overflow-wrap:anywhere]">
          {shared
            ? book.publisher
            : say('book-card.p-2', {
                reduce: book.copies.reduce(
                  (total, copy) => total + copy.quantity,
                  0,
                ),
              })}
          {!shared && book.publisher ? ` · ${book.publisher}` : ''}
          {book.locationName ? ` · ${book.locationName}` : ''}
        </p>
        {book.temporaryLocation && (
          <p className="mt-1 text-xs font-medium text-amber-800 dark:text-amber-300 [overflow-wrap:anywhere]">
            {say('book-card.p-3', {
              temporaryLocation: book.temporaryLocation,
            })}
          </p>
        )}
        <RatingStars className="mt-1.5" rating={book.rating} />
        <div className="mt-2 flex flex-wrap gap-1">
          {book.readingStatus && (
            <ReadingStatusBadge status={book.readingStatus} />
          )}
          {book.genres?.map((genre) => (
            <span
              className="inline-flex rounded-full border px-2 py-0.5 text-xs font-medium"
              key={genre}
            >
              {bookGenreLabels[genre]}
            </span>
          ))}
          {book.copies.some((copy) => copy.acquisitionCondition === 'used') && (
            <span className="inline-flex rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-900">
              {say('options.used')}
            </span>
          )}
          {book.tags.map((tag) => (
            <span
              className="inline-flex rounded-full bg-muted px-2 py-0.5 text-xs font-medium"
              key={tag}
            >
              {tag}
            </span>
          ))}
          {book.language !== 'ja' && (
            <span className="inline-flex rounded-full bg-muted px-2 py-0.5 text-xs font-medium">
              {
                {
                  ko: say('book-card.ko'),
                  en: say('book-card.en'),
                  other: say('book-card.other'),
                }[book.language]
              }
            </span>
          )}
        </div>
        {amazon && (
          <a
            className="relative z-10 mt-3 inline-flex min-h-9 items-center gap-1.5 rounded-lg border bg-background px-3 text-sm font-medium hover:bg-accent"
            href={amazon}
            target="_blank"
            rel="noreferrer"
          >
            {book.amazonProductUrl ? say('book-card.a') : say('book-card.a-2')}
            <ExternalLink className="size-4" />
          </a>
        )}
      </div>
    </article>
  )
}
