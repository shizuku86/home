import { Suspense, lazy } from 'react'
import { Download } from 'lucide-react'

import { Loading } from '#/components/loading'
import { Button } from '#/components/ui/button'
import { useReadingNote } from '#/lib/books/use-reading-note'
import type { ReadingNoteStatus } from '#/lib/books/use-reading-note'

import { textOf } from '#/lib/text/text'
import appText from '#/text/app.gen'

const say = textOf(appText)
const MarkdownEditor = lazy(() => import('#/components/markdown-editor'))

export const readingNoteStatusText: Record<ReadingNoteStatus, string> = {
  get saved() {
    return say('reading-note.saved')
  },
  get waiting() {
    return say('reading-note.waiting')
  },
  get saving() {
    return say('sleep-session-form.button-2')
  },
  get failed() {
    return say('reading-note.failed')
  },
  get conflict() {
    return say('reading-note.conflict')
  },
}

/** `本のタイトル-読書メモ.md`, without characters file systems refuse. */
export function noteFileName(title: string) {
  // Characters Windows and macOS refuse in a file name, and line breaks.
  const safe = title.replace(/[\\/:*?"<>|\r\n\t]/g, '_').trim()
  return say('reading-note.message', {
    value: safe || say('library-kind-nav.label'),
  })
}

/**
 * The reader's own notes on a book, written like a page in note or Notion
 * and saved by themselves a moment after typing stops, so there is no save
 * button to forget.
 * How it saves is `useReadingNote`'s.
 */
export function ReadingNote<TBook>({
  owner,
  bookId,
  title,
  note,
  onSaved,
}: {
  /** Whose book: the tab's storage is kept per user. */
  owner: string
  bookId: string
  title: string
  note: string | null | undefined
  onSaved: (book: TBook) => void
}) {
  const {
    text,
    setText,
    editorKey,
    editorValue,
    status,
    theirs,
    keepMine,
    takeTheirs,
    download,
  } = useReadingNote({ owner, bookId, note, onSaved })

  return (
    <section aria-labelledby="reading-note-heading" className="mt-10">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-semibold" id="reading-note-heading">
          {say('reading-note.h2')}
        </h2>
        <div className="flex items-center gap-3">
          <p
            aria-live="polite"
            className={
              status === 'failed' || status === 'conflict'
                ? 'text-xs text-destructive'
                : 'text-xs text-muted-foreground'
            }
            data-testid="reading-note-status"
          >
            {readingNoteStatusText[status]}
          </p>
          <Button
            disabled={!text.trim()}
            size="sm"
            variant="outline"
            onClick={() => download(noteFileName(title))}
          >
            <Download /> {say('reading-note.button')}
          </Button>
        </div>
      </div>
      <p className="mt-1 text-xs text-muted-foreground">
        {say('reading-note.p')}
      </p>
      {theirs !== undefined && (
        <div
          className="mt-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-100"
          role="alert"
        >
          <p>{say('reading-note.p-2')}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button size="sm" onClick={keepMine}>
              {say('reading-note.button-2')}
            </Button>
            <Button size="sm" variant="outline" onClick={takeTheirs}>
              {say('reading-note.button-3')}
            </Button>
          </div>
        </div>
      )}
      <Suspense
        fallback={
          <Loading className="mt-3" label={say('reading-note.label')} />
        }
      >
        <MarkdownEditor
          className="mt-3"
          key={editorKey}
          label={say('reading-note.h2')}
          placeholder={say('reading-note.placeholder')}
          value={editorValue}
          onChange={setText}
        />
      </Suspense>
    </section>
  )
}
