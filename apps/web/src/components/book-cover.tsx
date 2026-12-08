import { useMemo, useState } from 'react'
import { BookOpen } from 'lucide-react'

import { amazonCoverUrl } from '../../../shared/amazon-url'
import { isGoogleCover, largerGoogleCover } from '../../../shared/google-cover'

import { cn } from '#/lib/utils'

interface CoverBook {
  isbn13: string | null
  coverImageUrl: string | null
}

/**
 * Cover images to try, best first. Google Books only gives small scans, so
 * Amazon's cover for the ISBN comes before a Google cover (or no cover);
 * a cover chosen by hand from elsewhere stays first.
 */
export function coverSources(book: CoverBook) {
  const stored = book.coverImageUrl || null
  const amazon = amazonCoverUrl(book.isbn13)
  const fromGoogle = !stored || isGoogleCover(stored)
  const sources = fromGoogle
    ? [amazon, stored && largerGoogleCover(stored), stored]
    : [stored, amazon]
  return [...new Set(sources.filter((url): url is string => !!url))]
}

/**
 * The first of the sources that loads. Amazon answers a missing cover with
 * a 1×1 image rather than an error, so a tiny Amazon image also moves on.
 */
export function useCoverSource(sources: string[]) {
  const key = sources.join('\n')
  const [failed, setFailed] = useState({ key, count: 0 })
  const count = failed.key === key ? failed.count : 0
  const next = () => setFailed({ key, count: count + 1 })
  return {
    src: sources.at(count) ?? null,
    onError: next,
    onLoad: (event: React.SyntheticEvent<HTMLImageElement>) => {
      const image = event.currentTarget
      if (image.naturalWidth <= 1 && image.src.includes('amazon.com/')) next()
    },
  }
}

/** A book's cover filling its box, or a book icon when none loads. */
export function BookCover({
  book,
  className,
  iconClassName,
}: {
  book: CoverBook
  className?: string
  iconClassName?: string
}) {
  const sources = useMemo(
    () => coverSources(book),
    [book.isbn13, book.coverImageUrl],
  )
  const { src, onError, onLoad } = useCoverSource(sources)
  if (!src)
    return (
      <BookOpen
        aria-hidden="true"
        className={cn(
          'm-auto h-full size-7 text-muted-foreground',
          iconClassName,
        )}
      />
    )
  return (
    <img
      key={src}
      alt=""
      className={cn('h-full w-full object-cover', className)}
      loading="lazy"
      referrerPolicy="no-referrer"
      src={src}
      onError={onError}
      onLoad={onLoad}
    />
  )
}
