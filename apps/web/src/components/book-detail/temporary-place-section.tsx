import { useState } from 'react'
import { SuggestedInput } from '#/components/book-fields/suggested-input'
import { Button } from '#/components/ui/button'
import { temporaryPlaces } from '#/lib/book-list/options'
import { patchBook } from './book-request'
import type { Book } from './types'
import { useBookChange } from './use-book-change'
import { FormAlert } from '#/components/form-alert'

import { textOf } from '#/lib/text/text'
import bookDetailText from '#/text/book-detail.gen'

const say = textOf(bookDetailText)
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
      () => say('temporary-place-section.text'),
    )

  return (
    <section aria-labelledby="temporary-place-heading" className="mt-5">
      <h2
        className="text-sm font-medium text-muted-foreground"
        id="temporary-place-heading"
      >
        {say('temporary-place-section.h2')}
      </h2>
      {book.temporaryLocation && (
        <div className="mt-1 flex flex-wrap items-center gap-2">
          <p className="text-sm" data-testid="temporary-place">
            {say('temporary-place-section.p')}
            <span className="font-semibold">{book.temporaryLocation}</span>
            {book.temporaryLocationAt &&
              say('temporary-place-section.p-2', {
                format: shortDate.format(new Date(book.temporaryLocationAt)),
              })}
          </p>
          <Button
            disabled={saving}
            size="sm"
            type="button"
            variant="outline"
            onClick={() => void save(null)}
          >
            {book.locationName
              ? say('temporary-place-section.button', {
                  locationName: book.locationName,
                })
              : say('temporary-place-section.button-2')}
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
        <SuggestedInput
          suggestions={temporaryPlaces().filter(
            (name) => name !== book.temporaryLocation,
          )}
          aria-label={
            book.temporaryLocation
              ? say('temporary-place-section.aria-label')
              : say('temporary-place-section.aria-label-2')
          }
          disabled={saving}
          placeholder={
            book.temporaryLocation
              ? say('temporary-place-section.placeholder')
              : say('temporary-place-section.placeholder-2')
          }
          value={place}
          onChange={(event) => setPlace(event.target.value)}
        />
        <Button
          disabled={
            saving || !place.trim() || place.trim() === book.temporaryLocation
          }
          type="submit"
          variant={book.temporaryLocation ? 'outline' : 'default'}
        >
          {book.temporaryLocation
            ? say('temporary-place-section.button-3')
            : say('temporary-place-section.button-4')}
        </Button>
      </form>
      <FormAlert className="mt-1 text-xs" message={error} />
    </section>
  )
}
