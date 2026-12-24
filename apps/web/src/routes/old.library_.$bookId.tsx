import { createFileRoute, Link, useNavigate } from '@tanstack/react-router'
import { errorText } from '#/lib/error-text'
import { useState } from 'react'
import { BackLink } from '#/components/back-link'
import { BookCopies } from '#/components/book-detail/book-copies'
import { BookEditForm } from '#/components/book-detail/book-edit-form'
import { BookOverview } from '#/components/book-detail/book-overview'
import { BookRequestError } from '#/components/book-detail/book-request-error'
import { patchBook } from '#/components/book-detail/book-request'
import { DeleteBook } from '#/components/book-detail/delete-book'
import { draftChange } from '#/components/book-detail/draft'
import type { Book } from '#/components/book-detail/types'
import { useShownBook } from '#/components/book-detail/use-shown-book'
import { LibraryGate } from '#/components/library-gate'
import { PageLoading } from '#/components/loading'
import { ReadingNote } from '#/components/reading-note'
import { Button } from '#/components/ui/button'
import { booksFetch } from '#/lib/library-route'
import { useSealedLibrary } from '#/lib/sealed-library/sealed-library-context'
import { ShownToError, narrowFirst } from '#/lib/shown-to'
import { decodeBookId } from '../../../shared/book-url-id'

import { textOf } from '#/lib/text/text'
import libraryText from '#/text/library.gen'

const say = textOf(libraryText)
// The trailing underscore keeps this page outside the library list layout.
export const Route = createFileRoute('/old/library_/$bookId')({
  component: GatedBookDetail,
})

function GatedBookDetail() {
  return (
    <LibraryGate>
      <BookDetail />
    </LibraryGate>
  )
}

function BookDetail() {
  const { syncShelf } = useSealedLibrary()
  const bookId = decodeBookId(Route.useParams().bookId)
  const navigate = useNavigate()
  const page = useShownBook(bookId)
  const { book, draft, owner, error, notice } = page
  const [saving, setSaving] = useState(false)

  async function save() {
    if (!book || !draft) return
    setSaving(true)
    page.setError(undefined)
    page.setNotice(undefined)
    try {
      page.saved(await patchBook(bookId, draftChange(book, draft)))
    } catch (cause) {
      const status = cause instanceof BookRequestError ? cause.status : 0
      page.setError(
        status === 409
          ? say('library-book-id.set-error')
          : status === 400
            ? say('library-book-id.set-error-2')
            : say('library-book-id.set-error-3'),
      )
    } finally {
      setSaving(false)
    }
  }

  async function remove() {
    setSaving(true)
    page.setError(undefined)
    const erase = async () => {
      const response = await booksFetch(`/${bookId}`, {
        method: 'DELETE',
        credentials: 'include',
      })
      if (!response.ok) throw new Error(say('library-book-id.error'))
    }
    try {
      // A book someone sees goes off every shelf (the public copies too)
      // before it is deleted.
      if (book?.visibility === 'public' || book?.shownTo.length)
        await narrowFirst({
          books: (books) => books.filter((b) => b.id !== bookId),
          sync: syncShelf,
          save: erase,
        }).catch((cause: unknown) => {
          throw cause instanceof ShownToError && cause.step === 'shelf'
            ? new Error(say('library-book-id.error-2'))
            : new Error(say('library-book-id.error'))
        })
      else await erase()
      page.deleted()
      await navigate({ to: '/old/library' })
    } catch (cause) {
      page.setError(errorText(cause, say('library-book-id.error')))
      setSaving(false)
    }
  }

  if (page.loading) return <PageLoading />
  if (!book || !draft)
    return (
      <main className="mx-auto max-w-3xl px-6 py-12">
        <p className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          {error ?? say('library-book-id.p')}
        </p>
        <Button className="mt-6" variant="outline" asChild>
          <Link to="/old/library">{say('library-book-id.link')}</Link>
        </Button>
      </main>
    )

  return (
    <main className="mx-auto max-w-4xl px-5 py-8 sm:px-6 sm:py-12">
      <BackLink to="/old/library">{say('library-book-id.link')}</BackLink>

      {error && (
        <p className="mt-5 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          {error}
        </p>
      )}
      {notice && (
        <p className="mt-5 rounded-xl border bg-muted/50 p-4 text-sm">
          {notice}
        </p>
      )}

      {page.editing ? (
        <BookEditForm
          book={book}
          draft={draft}
          suggestions={page.suggestions}
          saving={saving}
          onChange={page.setDraft}
          onSubmit={() => void save()}
          onCancel={page.cancelEditing}
        />
      ) : (
        <>
          <BookOverview
            book={book}
            tagSuggestions={page.suggestions.tags}
            onChanged={page.changed}
            onTagged={page.tagged}
            onEdit={page.startEditing}
          />
          <ReadingNote<Book>
            bookId={book.id}
            key={`${owner ?? ''}:${book.id}`}
            owner={owner ?? ''}
            note={book.readingNote}
            title={book.title}
            onSaved={page.noted}
          />
          <BookCopies copies={book.copies} />
          <DeleteBook
            title={book.title}
            deleting={saving}
            error={error}
            onOpen={() => page.setError(undefined)}
            onConfirm={() => void remove()}
          />
        </>
      )}
    </main>
  )
}
