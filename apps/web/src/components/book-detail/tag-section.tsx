import { useState } from 'react'
import { TagInput } from '#/components/tag-input'
import { bookRequest } from './book-request'
import type { Book } from './types'
import { useBookChange } from './use-book-change'

import { textOf } from '#/lib/text/text'
import bookDetailText from '#/text/book-detail.gen'

const say = textOf(bookDetailText)
/**
 * Tags can be added here without opening the editor. Removing one stays in
 * the editor, so a stray tap cannot drop a tag.
 */
export function TagSection({
  book,
  suggestions,
  onChanged,
}: {
  book: Book
  suggestions: string[]
  onChanged: (book: Book) => void
}) {
  const { saving, error, run } = useBookChange()
  const [message, setMessage] = useState<string>()

  async function save(tags: string[]) {
    setMessage(undefined)
    const additions = tags.filter((tag) => !book.tags.includes(tag))
    await run(
      async () => {
        // Only the new tags go out, so tags added elsewhere since this page
        // loaded are kept.
        onChanged(
          await bookRequest<Book>(`/${book.id}/tags`, 'POST', {
            tags: additions,
          }),
        )
        setMessage(
          say('tag-section.set-message', {
            join: additions.join(say('tag-section.join')),
          }),
        )
      },
      () => say('tag-section.text'),
    )
  }

  const said = message ?? error
  return (
    <section aria-labelledby="tags-heading" className="mt-5">
      <h2
        className="text-sm font-medium text-muted-foreground"
        id="tags-heading"
      >
        {say('tag-section.h2')}
      </h2>
      <div className="mt-1 max-w-md">
        <TagInput
          disabled={saving}
          id="quick-book-tags"
          label={say('tag-section.label')}
          removable={false}
          suggestions={suggestions}
          tags={book.tags}
          onChange={(tags) => void save(tags)}
        />
      </div>
      {said && (
        <p className="mt-1 text-xs text-muted-foreground" role="status">
          {said}
        </p>
      )}
    </section>
  )
}
