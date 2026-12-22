import { createFileRoute } from '@tanstack/react-router'

import { libraryRoute } from '#/lib/library-route'
import { NewSpaceGate } from '#/new-ui/keys/new-space-gate'
import { LibraryCovers, useLibraryBooks } from '#/new-ui/library/library-covers'
import { NewFrame } from '#/new-ui/new-frame'

import { textOf } from '#/lib/text/text'
import newLibraryText from '#/text/new-library.gen'

const say = textOf(newLibraryText)

export const Route = createFileRoute('/new_/library')({
  head: () => ({ meta: [{ title: say('title') }] }),
  component: NewLibrary,
})

/**
 * The new library (試作, docs/new-ui.md): the middle wide, its covers side
 * by side; the right column narrow, kept for what comes next.
 */
function NewLibrary() {
  return (
    <NewFrame wide title={say('title')} subtitle={<Count />}>
      <NewSpaceGate
        route={libraryRoute}
        name={say('title')}
        opening={say('opening')}
        current="/library"
      >
        <LibraryCovers />
      </NewSpaceGate>
    </NewFrame>
  )
}

/** How many books, once read (the line is kept meanwhile). */
function Count() {
  const { books } = useLibraryBooks()
  return (
    <span className={books ? undefined : 'invisible'}>
      {say('count', { count: (books?.length ?? 0).toLocaleString() })}
    </span>
  )
}
