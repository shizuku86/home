import { isAmazonCover } from '#/lib/book-list/cover-state'
import { patchBook } from './book-request'
import type { Book } from './types'
import { useBookChange } from './use-book-change'
import { FormAlert } from '#/components/form-alert'

import { textOf } from '#/lib/text/text'
import bookDetailText from '#/text/book-detail.gen'

const say = textOf(bookDetailText)
/**
 * Whether the cover is a good one: Amazon's are on their own; any other can
 * be judged good by hand, which holds until the cover changes.
 */
export function CoverQualitySection({
  book,
  onChanged,
}: {
  book: Book
  onChanged: (book: Book) => void
}) {
  const { saving, error, run } = useBookChange()
  if (!book.coverImageUrl)
    return (
      <p className="text-xs text-muted-foreground" data-testid="cover-quality">
        {say('cover-quality-section.p')}
      </p>
    )
  if (isAmazonCover(book.coverImageUrl))
    return (
      <p className="text-xs text-muted-foreground" data-testid="cover-quality">
        {say('cover-quality-section.p-2')}
      </p>
    )

  const save = (coverApproved: boolean) =>
    run(
      async () => onChanged(await patchBook(book.id, { coverApproved })),
      () => say('cover-quality-section.text'),
    )

  return (
    <div className="text-xs" data-testid="cover-quality">
      <label className="inline-flex min-h-9 items-center gap-2 text-sm">
        <input
          checked={!!book.coverApproved}
          className="size-4 accent-primary"
          disabled={saving}
          type="checkbox"
          onChange={(event) => void save(event.target.checked)}
        />
        {say('cover-quality-section.label')}
      </label>
      <p className="text-muted-foreground">
        {say('cover-quality-section.p-3')}
      </p>
      <FormAlert className="mt-1 text-xs" message={error} />
    </div>
  )
}
