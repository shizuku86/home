import { createFileRoute } from '@tanstack/react-router'

import { libraryRoute } from '#/lib/library-route'
import { NewSpaceGate } from '#/new-ui/keys/new-space-gate'
import { NewBookDetail } from '#/new-ui/library/detail/book-detail-page'
import { NewFrame } from '#/new-ui/new-frame'
import { decodeBookId } from '../../../shared/book-url-id'

import { textOf } from '#/lib/text/text'
import newBookDetailText from '#/text/new-book-detail.gen'
import newLibraryText from '#/text/new-library.gen'

const say = textOf(newBookDetailText)
const sayLibrary = textOf(newLibraryText)

export const Route = createFileRoute('/new_/library_/$bookId')({
  head: () => ({ meta: [{ title: say('title') }] }),
  component: NewBookPage,
})

/** A book's page in the new UI (試作, docs/new-ui.md). */
function NewBookPage() {
  const bookId = decodeBookId(Route.useParams().bookId)
  return (
    <NewFrame back="/new/library" title={say('title')}>
      <NewSpaceGate
        route={libraryRoute}
        name={sayLibrary('title')}
        opening={sayLibrary('opening')}
        current="/library"
      >
        <NewBookDetail key={bookId} bookId={bookId} />
      </NewSpaceGate>
    </NewFrame>
  )
}
