import { isAmazonCover } from '#/lib/book-list/cover-state'
import { patchBook } from './book-request'
import type { Book } from './types'
import { useBookChange } from './use-book-change'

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
        書影がありません。編集から表紙画像URLを設定できます。
      </p>
    )
  if (isAmazonCover(book.coverImageUrl))
    return (
      <p className="text-xs text-muted-foreground" data-testid="cover-quality">
        Amazonの書影です。良い書影として扱います。
      </p>
    )

  const save = (coverApproved: boolean) =>
    run(
      async () => onChanged(await patchBook(book.id, { coverApproved })),
      () => '書影の判定を保存できませんでした。',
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
        良い書影
      </label>
      <p className="text-muted-foreground">
        確認して問題のない書影なら、チェックを入れてください。書影を変えると外れます。
      </p>
      {error && (
        <p className="mt-1 text-destructive" role="alert">
          {error}
        </p>
      )}
    </div>
  )
}
