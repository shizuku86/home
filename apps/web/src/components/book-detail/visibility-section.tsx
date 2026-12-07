import { Button } from '#/components/ui/button'
import { useSealedLibrary } from '#/lib/sealed-library/sealed-library-context'
import { ShownToError, changeVisibility } from '#/lib/shown-to'
import { patchBook } from './book-request'
import type { Book } from './types'
import { useBookChange } from './use-book-change'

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
          ? 'フォロワーの本棚から外せなかったので、非公開にしていません。通信を確かめて、もう一度お試しください。'
          : '公開の設定を保存できませんでした。',
    )

  return (
    <section aria-labelledby="visibility-heading" className="mt-5">
      <h2
        className="text-sm font-medium text-muted-foreground"
        id="visibility-heading"
      >
        公開
      </h2>
      <div className="mt-1 flex flex-wrap items-center gap-2">
        <p className="text-sm" data-testid="visibility">
          {saving && isPublic
            ? '保存しています…'
            : isPublic
              ? '公開中（フォロワーの本棚に表示されます）'
              : '非公開（自分だけ）'}
        </p>
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={saving}
          onClick={() => void toggle()}
        >
          {isPublic ? '非公開にする' : '公開する'}
        </Button>
      </div>
      {error && (
        <p role="alert" className="mt-1 text-sm text-destructive">
          {error}
        </p>
      )}
    </section>
  )
}
