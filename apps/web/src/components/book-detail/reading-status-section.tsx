import { useState } from 'react'
import { ReadingStatusPicker } from '#/components/book-classification-inputs'
import { readingStatusLabels } from '../../../../shared/book-classification'
import type { ReadingStatus } from '../../../../shared/book-classification'
import { patchBook } from './book-request'
import type { Book } from './types'
import { useBookChange } from './use-book-change'

/** Switches 積読 / 読書中 / 読了 / 挫折 at once, without opening the editor. */
export function ReadingStatusSection({
  book,
  onChanged,
}: {
  book: Book
  onChanged: (book: Book) => void
}) {
  const { saving, error, run } = useBookChange()
  const [message, setMessage] = useState<string>()
  const current = book.readingStatus ?? 'unread'

  async function change(status: ReadingStatus) {
    if (status === current) return
    setMessage(undefined)
    await run(
      async () => {
        onChanged(await patchBook(book.id, { readingStatus: status }))
        setMessage(`「${readingStatusLabels[status]}」にしました。`)
      },
      () => '読書状態を変更できませんでした。',
    )
  }

  const said = message ?? error
  return (
    <section aria-labelledby="reading-status-heading" className="mt-5">
      <h2
        className="text-sm font-medium text-muted-foreground"
        id="reading-status-heading"
      >
        読書状態
      </h2>
      <div className="mt-1">
        <ReadingStatusPicker
          disabled={saving}
          value={current}
          onChange={(status) => void change(status)}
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
