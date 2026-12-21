import { Button } from '#/components/ui/button'
import { useSealedLibrary } from '#/lib/sealed-library/sealed-library-context'
import { ShownToError, changeVisibility } from '#/lib/shown-to'
import { patchBook } from './book-request'
import type { Book } from './types'
import { useBookChange } from './use-book-change'
import { FormAlert } from '#/components/form-alert'

import { textOf } from '#/lib/text/text'
import bookDetailText from '#/text/book-detail.gen'

const say = textOf(bookDetailText)
/** Whether followers see this book on the shelf (4.9). */
export function VisibilitySection({
  book,
  onChanged,
}: {
  book: Book
  onChanged: (book: Book) => void
}) {
  const { syncShelf } = useSealedLibrary()
  const { saving, error, run } = useBookChange()
  const isPublic = book.visibility === 'public'

  const toggle = () =>
    run(
      async () =>
        // Made private: taken off the shelves first, then saved.
        onChanged(
          await changeVisibility({
            bookId: book.id,
            show: !isPublic,
            sync: syncShelf,
            save: () =>
              patchBook(book.id, {
                visibility: isPublic ? 'private' : 'public',
              }),
          }),
        ),
      (cause) =>
        cause instanceof ShownToError && cause.step === 'shelf'
          ? say('visibility-section.text')
          : say('visibility-section.text-2'),
    )

  return (
    <section aria-labelledby="visibility-heading" className="mt-5">
      <h2
        className="text-sm font-medium text-muted-foreground"
        id="visibility-heading"
      >
        {say('visibility-section.h2')}
      </h2>
      <div className="mt-1 flex flex-wrap items-center gap-2">
        <p className="text-sm" data-testid="visibility">
          {saving && isPublic
            ? say('visibility-section.p')
            : isPublic
              ? say('visibility-section.p-2')
              : say('visibility-section.p-3')}
        </p>
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={saving}
          onClick={() => void toggle()}
        >
          {isPublic
            ? say('visibility-section.button')
            : say('visibility-section.button-2')}
        </Button>
      </div>
      <FormAlert className="mt-1" message={error} />
    </section>
  )
}
