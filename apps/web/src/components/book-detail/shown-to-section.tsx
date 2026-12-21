import { useActingAccount } from '#/lib/acting-account'
import { useSealedLibrary } from '#/lib/sealed-library/sealed-library-context'
import { ShownToError, changeShownTo } from '#/lib/shown-to'
import { patchBook } from './book-request'
import type { Book } from './types'
import { useBookChange } from './use-book-change'
import { FormAlert } from '#/components/form-alert'

import { textOf } from '#/lib/text/text'
import bookDetailText from '#/text/book-detail.gen'

const say = textOf(bookDetailText)
/**
 * Which added accounts' followers see this book (docs/accounts-design.md
 * A2-4): a checkbox each, shown only when there are added accounts. A
 * book taken off an account leaves its shelf before it is saved.
 */
export function ShownToSection({
  book,
  onChanged,
}: {
  book: Book
  onChanged: (book: Book) => void
}) {
  const { syncShelf } = useSealedLibrary()
  const { personas } = useActingAccount()
  const added = personas?.filter((p) => !p.first) ?? []
  const { saving, error, run } = useBookChange()
  if (!added.length) return null
  const shownTo = book.shownTo

  const change = (persona: string, show: boolean) =>
    run(
      async () =>
        onChanged(
          await changeShownTo({
            bookId: book.id,
            current: shownTo,
            persona,
            show,
            sync: syncShelf,
            save: (next) => patchBook(book.id, { shownTo: next }),
          }),
        ),
      (cause) =>
        cause instanceof ShownToError && cause.step === 'shelf'
          ? say('shown-to-section.text')
          : say('shown-to-section.text-2'),
    )

  return (
    <fieldset className="mt-5">
      <legend className="text-sm font-medium text-muted-foreground">
        {say('shown-to-section.legend')}
      </legend>
      <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1">
        {added.map((persona) => (
          <label key={persona.id} className="flex items-center gap-2 text-sm">
            <input
              checked={shownTo.includes(persona.id)}
              className="size-4"
              disabled={saving}
              type="checkbox"
              onChange={(event) =>
                void change(persona.id, event.target.checked)
              }
            />
            {persona.name}
          </label>
        ))}
      </div>
      <FormAlert className="mt-1" message={error} />
    </fieldset>
  )
}
