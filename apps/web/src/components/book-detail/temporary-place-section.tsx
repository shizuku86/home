import { useState } from 'react'
import { inputClassName } from '#/components/auth-card'
import { Button } from '#/components/ui/button'
import { temporaryPlaces } from '#/lib/book-list/options'
import { patchBook } from './book-request'
import type { Book } from './types'
import { useBookChange } from './use-book-change'

const shortDate = new Intl.DateTimeFormat('ja-JP', {
  month: 'numeric',
  day: 'numeric',
})

/**
 * Where the book is for now (鞄の中, 車の中), apart from where it is kept.
 * Recorded and cleared here without opening the editor.
 */
export function TemporaryPlaceSection({
  book,
  onChanged,
}: {
  book: Book
  onChanged: (book: Book) => void
}) {
  const [place, setPlace] = useState('')
  const { saving, error, run } = useBookChange()

  const save = (temporaryLocation: string | null) =>
    run(
      async () => {
        onChanged(await patchBook(book.id, { temporaryLocation }))
        setPlace('')
      },
      () => '一時的な場所を保存できませんでした。',
    )

  return (
    <section aria-labelledby="temporary-place-heading" className="mt-5">
      <h2
        className="text-sm font-medium text-muted-foreground"
        id="temporary-place-heading"
      >
        一時的な場所
      </h2>
      {book.temporaryLocation && (
        <div className="mt-1 flex flex-wrap items-center gap-2">
          <p className="text-sm" data-testid="temporary-place">
            いまは
            <span className="font-semibold">{book.temporaryLocation}</span>
            {book.temporaryLocationAt &&
              `（${shortDate.format(new Date(book.temporaryLocationAt))}から）`}
          </p>
          <Button
            disabled={saving}
            size="sm"
            type="button"
            variant="outline"
            onClick={() => void save(null)}
          >
            {book.locationName
              ? `${book.locationName}に戻した`
              : 'いつもの場所に戻した'}
          </Button>
        </div>
      )}
      {/* Also shown while it is out: a book can move from 鞄の中 to 車の中. */}
      <form
        className="mt-2 flex max-w-md gap-2"
        onSubmit={(event) => {
          event.preventDefault()
          if (place.trim() && place.trim() !== book.temporaryLocation)
            void save(place)
        }}
      >
        <input
          aria-label={
            book.temporaryLocation
              ? '別の一時的な場所'
              : '一時的に置いている場所'
          }
          className={inputClassName}
          disabled={saving}
          list="temporary-place-options"
          placeholder={
            book.temporaryLocation ? '移した先' : '鞄の中・車の中など'
          }
          value={place}
          onChange={(event) => setPlace(event.target.value)}
        />
        <datalist id="temporary-place-options">
          {temporaryPlaces
            .filter((name) => name !== book.temporaryLocation)
            .map((name) => (
              <option key={name} value={name} />
            ))}
        </datalist>
        <Button
          disabled={
            saving || !place.trim() || place.trim() === book.temporaryLocation
          }
          type="submit"
          variant={book.temporaryLocation ? 'outline' : 'default'}
        >
          {book.temporaryLocation ? '移した' : '記録'}
        </Button>
      </form>
      {error && (
        <p className="mt-1 text-xs text-destructive" role="alert">
          {error}
        </p>
      )}
    </section>
  )
}
