import { useEffect, useState } from 'react'
import { RatingPicker } from '#/components/rating'
import { canRate } from '../../../../shared/book-classification'
import { bookRequest } from './book-request'
import type { Book } from './types'
import { useBookChange } from './use-book-change'

import { textOf } from '#/lib/text/text'
import bookDetailText from '#/text/book-detail.gen'

const say = textOf(bookDetailText)
/**
 * The owner's rating, 1.0 to 5.0. Only books the owner has started (読書中,
 * 読了, 挫折) can be rated. Manga in a series are rated as a whole series by
 * default, since one story spans every volume; other books (shinsho, novels
 * in a label) are rated one by one, with the series as an option.
 */
export function RatingSection({
  book,
  onRated,
}: {
  book: Book
  onRated: (book: Book) => void
}) {
  const inSeries = !!book.seriesId
  const [scope, setScope] = useState<'series' | 'book'>(
    inSeries && book.genres.includes('manga') ? 'series' : 'book',
  )
  const { saving, error, run, clearError } = useBookChange()
  const [message, setMessage] = useState<string>()
  const ratable = canRate(book.readingStatus)
  useEffect(() => {
    setMessage(undefined)
    clearError()
  }, [ratable, clearError])

  async function rate(rating: number | null) {
    setMessage(undefined)
    await run(
      async () => {
        const bookUrl = `/${book.id}`
        let updatedCount: number | undefined
        if (scope === 'series' && book.seriesId)
          updatedCount = (
            await bookRequest<{ updated: number }>(
              `/series/${encodeURIComponent(book.seriesId)}/rating`,
              'PUT',
              { rating },
            )
          ).updated
        else await bookRequest<Book>(bookUrl, 'PATCH', { rating })
        onRated(await bookRequest<Book>(bookUrl, 'GET'))
        setMessage(
          updatedCount === undefined
            ? rating
              ? say('rating-section.set-message')
              : say('rating-section.set-message-2')
            : rating
              ? say('rating-section.set-message-3', { updatedCount })
              : say('rating-section.set-message-4', { updatedCount }),
        )
      },
      () => say('rating-section.text'),
    )
  }

  const said = message ?? error
  return (
    <section aria-labelledby="rating-heading" className="mt-5">
      <h2
        className="text-sm font-medium text-muted-foreground"
        id="rating-heading"
      >
        {say('rating-section.h2')}
      </h2>
      {!ratable ? (
        <p className="mt-1 text-sm text-muted-foreground">
          {say('rating-section.p')}
        </p>
      ) : (
        <div className="mt-1">
          <RatingPicker disabled={saving} value={book.rating} onChange={rate} />
        </div>
      )}
      {ratable && inSeries && (
        <fieldset className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm">
          <legend className="sr-only">{say('rating-section.legend')}</legend>
          <label className="inline-flex items-center gap-1.5">
            <input
              checked={scope === 'series'}
              name="rating-scope"
              type="radio"
              onChange={() => setScope('series')}
            />
            {say('rating-section.label')}
            {book.seriesName}
            {say('rating-section.label-2')}
          </label>
          <label className="inline-flex items-center gap-1.5">
            <input
              checked={scope === 'book'}
              name="rating-scope"
              type="radio"
              onChange={() => setScope('book')}
            />
            {say('rating-section.label-3')}
          </label>
        </fieldset>
      )}
      {said && (
        <p className="mt-1 text-xs text-muted-foreground" role="status">
          {said}
        </p>
      )}
    </section>
  )
}
