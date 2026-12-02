import { createFileRoute, Link } from '@tanstack/react-router'
import { useEffect, useState } from 'react'
import { BackLink } from '#/components/back-link'
import { KeyUnlock, messageOf } from '#/components/key-forms'
import { PageLoading } from '#/components/loading'
import { Button } from '#/components/ui/button'
import { listPeople, readShelf } from '#/lib/follows'
import type { ShelfBook } from '#/lib/follows'
import { useKeyring } from '#/lib/keyring'
import { readingStatusLabels } from '../../../shared/book-classification'

// Someone's shelf, as their followers see it (docs/e2ee-design.md 4.9).

// The shelf may come from a newer app: an unknown status shows nothing.
const statusLabels: Partial<Record<string, string>> = readingStatusLabels

export const Route = createFileRoute('/people_/$id')({ component: Shelf })

function Shelf() {
  const keyring = useKeyring()
  if (keyring.status === 'loading') return <PageLoading label="確認中…" />
  if (keyring.status === 'signed-out')
    return (
      <main className="mx-auto max-w-xl px-6 py-16">
        <h1 className="text-2xl font-semibold">ログインが必要です</h1>
        <Button className="mt-6" asChild>
          <Link to="/login">ログインへ</Link>
        </Button>
      </main>
    )
  return (
    <main className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
      <BackLink to="/people">みんなへ戻る</BackLink>
      {keyring.status === 'error' && (
        <p role="alert" className="mt-6 text-sm text-destructive">
          {keyring.error}
        </p>
      )}
      {keyring.status === 'locked' && <KeyUnlock />}
      {keyring.status === 'unlocked' && <Books />}
    </main>
  )
}

function Books() {
  const { id } = Route.useParams()
  const keyring = useKeyring()
  const store = keyring.store
  const [name, setName] = useState<string>()
  const [books, setBooks] = useState<ShelfBook[] | null>()
  const [message, setMessage] = useState<string>()

  useEffect(() => {
    if (!store) return
    let current = true
    Promise.all([listPeople(), readShelf(store, id)])
      .then(([people, shelf]) => {
        if (!current) return
        setName(people.find((p) => p.id === id)?.name ?? '')
        setBooks(shelf ?? null)
      })
      .catch((cause: unknown) => {
        if (current) setMessage(messageOf(cause))
      })
    return () => {
      current = false
    }
  }, [store, id])

  if (message)
    return (
      <p role="alert" className="mt-6 text-sm text-destructive">
        {message}
      </p>
    )
  if (books === undefined) return <PageLoading label="本棚を開いています…" />
  return (
    <>
      <h1 className="text-2xl font-semibold tracking-tight">
        {name ? `${name}さんの本棚` : '本棚'}
      </h1>
      {books === null ? (
        <p className="mt-4 text-sm text-muted-foreground">
          フォローが許可されると、ここに本棚が表示されます。
        </p>
      ) : (
        <>
          <p className="mt-1 text-sm text-muted-foreground">{books.length}冊</p>
          <ul className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
            {books.map((book, index) => (
              <li key={index} data-testid="shelf-book" className="min-w-0">
                <div className="aspect-[2/3] overflow-hidden rounded-lg border bg-muted">
                  {book.coverImageUrl && (
                    <img
                      src={book.coverImageUrl}
                      alt=""
                      loading="lazy"
                      referrerPolicy="no-referrer"
                      className="size-full object-cover"
                    />
                  )}
                </div>
                <p className="mt-2 line-clamp-2 text-sm font-medium">
                  {book.title}
                  {book.volumeNumber && !book.title.includes(book.volumeNumber)
                    ? ` ${book.volumeNumber}`
                    : ''}
                </p>
                <p className="truncate text-xs text-muted-foreground">
                  {book.authors.join('、')}
                </p>
                <p className="text-xs text-muted-foreground">
                  {statusLabels[book.readingStatus] ?? ''}
                  {book.rating !== null && ` ・ ★${book.rating}`}
                </p>
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  )
}
