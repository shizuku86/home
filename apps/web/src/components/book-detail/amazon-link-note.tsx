import { ExternalLink } from 'lucide-react'
import { Button } from '#/components/ui/button'
import {
  amazonLinkState,
  amazonProductUrlFromIsbn,
} from '../../../../shared/amazon-url'
import { patchBook } from './book-request'
import type { Book } from './types'
import { useBookChange } from './use-book-change'
import { FormAlert } from '#/components/form-alert'

import { textOf } from '#/lib/text/text'
import bookDetailText from '#/text/book-detail.gen'

const say = textOf(bookDetailText)
/**
 * When the Amazon page is not the ISBN's own (a `B0…` product, most often
 * the Kindle edition), says so and offers the ISBN's page instead.
 */
export function AmazonLinkNote({
  book,
  onChanged,
}: {
  book: Book
  onChanged: (book: Book) => void
}) {
  const { saving, error, run } = useBookChange()
  if (amazonLinkState(book.isbn13, book.amazonProductUrl) !== 'other')
    return null
  const isbnPage = book.isbn13 ? amazonProductUrlFromIsbn(book.isbn13) : null

  const useIsbnPage = () =>
    run(
      async () =>
        onChanged(await patchBook(book.id, { amazonProductUrl: isbnPage })),
      () => say('amazon-link-note.text'),
    )

  return (
    <div
      className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-100"
      data-testid="amazon-link-note"
    >
      <p>{say('amazon-link-note.p')}</p>
      {isbnPage ? (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <a
            className="inline-flex items-center gap-1 underline underline-offset-4"
            href={isbnPage}
            rel="noreferrer"
            target="_blank"
          >
            {say('amazon-link-note.a')} <ExternalLink className="size-3.5" />
          </a>
          <Button
            disabled={saving}
            size="sm"
            variant="outline"
            onClick={() => void useIsbnPage()}
          >
            {saving
              ? say('amazon-link-note.button')
              : say('amazon-link-note.button-2')}
          </Button>
        </div>
      ) : (
        <p className="mt-2 text-xs">{say('amazon-link-note.p-2')}</p>
      )}
      <FormAlert className="mt-2" message={error} />
    </div>
  )
}
