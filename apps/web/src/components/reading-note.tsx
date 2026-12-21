import { Suspense, lazy, useEffect, useRef, useState } from 'react'
import { Download } from 'lucide-react'

import { Loading } from '#/components/loading'
import { Button } from '#/components/ui/button'
import { readStored, writeStored } from '#/lib/stored'
import { booksFetch } from '#/lib/library-route'

import { textOf } from '#/lib/text/text'
import appText from '#/text/app.gen'

const say = textOf(appText)
const MarkdownEditor = lazy(() => import('#/components/markdown-editor'))

/** How long typing may pause before the note is saved. */
const saveDelay = 1200
/**
 * The largest body a browser sends while the page closes (`keepalive`,
 * 64 KiB) less room for the rest of the request. A longer note waits in
 * this tab's storage and is sent on the next visit instead.
 */
const keepaliveLimit = 60_000

type Status = 'saved' | 'waiting' | 'saving' | 'failed' | 'conflict'

const statusText: Record<Status, string> = {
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

/** A note typed but not yet saved, kept in this tab until it is. */
interface Draft {
  text: string
  /** The saved note it was written on. */
  base: string
}

/**
 * The reader's own notes on a book, written like a page in note or Notion
 * and saved by themselves a moment after typing stops, so there is no save
 * button to forget.
 *
 * Saves go one at a time, each over the note it was written on: when
 * another tab or device saved a newer note meanwhile, nothing is
 * overwritten and the reader chooses which to keep. Until a save is
 * confirmed, the text also waits in this tab's storage, so leaving the
 * page never loses it.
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
  const draftKey = `note-draft:${owner}:${bookId}`
  const [start] = useState(() => {
    const draft = readStored<Draft>('session', draftKey)
    return draft && draft.text !== (note ?? '')
      ? draft
      : { text: note ?? '', base: note ?? '' }
  })
  const [text, setText] = useState(start.text)
  const [editorKey, setEditorKey] = useState(0)
  const [editorValue, setEditorValue] = useState(start.text)
  const [status, setStatus] = useState<Status>(
    start.text === start.base ? 'saved' : 'waiting',
  )
  const [theirs, setTheirs] = useState<string>()
  // The saved note the next save is written over.
  const base = useRef(start.base)
  const latest = useRef(text)
  latest.current = text
  const saving = useRef(false)
  const again = useRef(false)
  const conflicted = useRef(false)
  const onSavedRef = useRef(onSaved)
  onSavedRef.current = onSaved

  const send = (markdown: string, over: string, keepalive = false) =>
    booksFetch(`/${bookId}`, {
      method: 'PATCH',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ readingNote: markdown, readingNoteBase: over }),
      keepalive,
    })

  async function save() {
    if (conflicted.current) return
    // One at a time: what is typed meanwhile follows when this one is done.
    if (saving.current) {
      again.current = true
      return
    }
    const markdown = latest.current
    if (markdown === base.current) {
      setStatus('saved')
      return
    }
    saving.current = true
    setStatus('saving')
    try {
      const response = await send(markdown, base.current)
      if (response.status === 409) {
        const body = (await response.json()) as { readingNote?: string | null }
        conflicted.current = true
        setTheirs(body.readingNote ?? '')
        setStatus('conflict')
        return
      }
      if (!response.ok) throw new Error()
      base.current = markdown
      if (latest.current === markdown)
        writeStored('session', draftKey, undefined)
      onSavedRef.current((await response.json()) as TBook)
      setStatus(latest.current === markdown ? 'saved' : 'waiting')
    } catch {
      setStatus('failed')
    } finally {
      saving.current = false
      if (again.current) {
        again.current = false
        void save()
      }
    }
  }
  const saveRef = useRef(save)
  saveRef.current = save

  // A pause in typing saves; until then, the text waits in the tab.
  useEffect(() => {
    if (text === base.current && !conflicted.current) {
      writeStored('session', draftKey, undefined)
      return
    }
    writeStored('session', draftKey, { text, base: base.current })
    // While the reader chooses which note to keep, the text is still kept
    // in the tab, but nothing is saved over the other note.
    if (conflicted.current) return
    setStatus('waiting')
    const timer = setTimeout(() => void saveRef.current(), saveDelay)
    return () => clearTimeout(timer)
  }, [text, draftKey])

  // A newer saved note comes in (a fresh copy behind the one this tab
  // kept, or a save from elsewhere): shown, unless there is something typed
  // here that is not saved yet, which the next save checks against it.
  useEffect(() => {
    const incoming = note ?? ''
    if (incoming === base.current) return
    if (latest.current !== base.current || saving.current || conflicted.current)
      return
    base.current = incoming
    writeStored('session', draftKey, undefined)
    setText(incoming)
    setEditorValue(incoming)
    setEditorKey((key) => key + 1)
    setStatus('saved')
  }, [note, draftKey])

  // A draft from an earlier visit is sent at once.
  useEffect(() => {
    if (start.text !== start.base) void saveRef.current()
  }, [start])

  // Leaving: going to another page of this site saves as usual; closing
  // the page sends what fits, and the rest waits in the tab's storage.
  useEffect(() => {
    const unload = () => {
      const markdown = latest.current
      if (conflicted.current || markdown === base.current) return
      const body = JSON.stringify({
        readingNote: markdown,
        readingNoteBase: base.current,
      })
      if (new TextEncoder().encode(body).byteLength <= keepaliveLimit)
        void send(markdown, base.current, true)
    }
    window.addEventListener('pagehide', unload)
    return () => {
      window.removeEventListener('pagehide', unload)
      void saveRef.current()
    }
  }, [bookId])

  /** Keeps the text on screen, over the newer note saved elsewhere. */
  function keepMine() {
    if (theirs === undefined) return
    base.current = theirs
    conflicted.current = false
    setTheirs(undefined)
    void save()
  }

  /** Takes the newer note saved elsewhere, dropping the text on screen. */
  function takeTheirs() {
    if (theirs === undefined) return
    base.current = theirs
    conflicted.current = false
    writeStored('session', draftKey, undefined)
    setTheirs(undefined)
    setText(theirs)
    setEditorValue(theirs)
    setEditorKey((key) => key + 1)
    setStatus('saved')
  }

  function download() {
    // A text file ends with a line break.
    const blob = new Blob([text + '\n'], {
      type: 'text/markdown;charset=utf-8',
    })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = noteFileName(title)
    link.click()
    URL.revokeObjectURL(url)
  }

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
            {statusText[status]}
          </p>
          <Button
            disabled={!text.trim()}
            size="sm"
            variant="outline"
            onClick={download}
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
