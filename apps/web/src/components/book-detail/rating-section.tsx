import { useEffect, useState } from 'react'
import { RatingPicker } from '#/components/rating'
import { canRate } from '../../../../shared/book-classification'
import { bookRequest } from './book-request'
import type { Book } from './types'
import { useBookChange } from './use-book-change'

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
    inSeries && book.genres?.includes('manga') ? 'series' : 'book',
  )
  const { saving, error, run, clearError } = useBookChange()
  const [message, setMessage] = useState<string>()
  const ratable = canRate(book.readingStatus ?? 'unread')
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
              ? '評価を保存しました。'
              : '評価を消しました。'
            : rating
              ? `シリーズの${updatedCount}冊に評価を付けました（積読の巻は除きます）。`
              : `シリーズの${updatedCount}冊の評価を消しました。`,
        )
      },
      () => '評価を保存できませんでした。',
    )
  }

  const said = message ?? error
  return (
    <section aria-labelledby="rating-heading" className="mt-5">
      <h2
        className="text-sm font-medium text-muted-foreground"
        id="rating-heading"
      >
        私の評価
      </h2>
      {!ratable ? (
        <p className="mt-1 text-sm text-muted-foreground">
          積読の本は評価できません。読書状態を「読書中」「読了」「挫折」にすると評価できます。
        </p>
      ) : (
        <div className="mt-1">
          <RatingPicker disabled={saving} value={book.rating} onChange={rate} />
        </div>
      )}
      {ratable && inSeries && (
        <fieldset className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm">
          <legend className="sr-only">評価を付ける範囲</legend>
          <label className="inline-flex items-center gap-1.5">
            <input
              checked={scope === 'series'}
              name="rating-scope"
              type="radio"
              onChange={() => setScope('series')}
            />
            シリーズ全体（{book.seriesName}）
          </label>
          <label className="inline-flex items-center gap-1.5">
            <input
              checked={scope === 'book'}
              name="rating-scope"
              type="radio"
              onChange={() => setScope('book')}
            />
            この本だけ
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
