import { useMemo, useState } from 'react'
import { Search } from 'lucide-react'

import { blankLine, draftOf } from '#/components/quotes/quote-draft'
import type { QuoteDraft } from '#/components/quotes/quote-draft'
import { useQuotes } from '#/components/quotes/use-quotes'
import { quoteMatches } from '#/lib/quotes/quote-search'
import { quoteLimits } from '#/lib/quotes/quote-types'
import { quotesRoute } from '#/lib/quotes/quotes-route'
import { cn } from '#/lib/utils'
import { NewSpaceGate } from '../keys/new-space-gate'
import { NewButton } from '../new-button'
import { NewFrame } from '../new-frame'
import { QuoteFormDialog } from './quote-dialogs'
import type { QuoteChange } from './quote-dialogs'
import { QuoteRow } from './quote-row'

import { textOf } from '#/lib/text/text'
import newQuotesText from '#/text/new-quotes.gen'
import quotesText from '#/text/quotes.gen'

const say = textOf(newQuotesText)
const old = textOf(quotesText)

/** Quotes shown at once; more on request. */
const shownAtOnce = 30

/**
 * 名言集 (docs/new-ui.md): words read or heard, kept as if their speakers
 * had posted them, newest first. Only their collector sees them.
 */
export function QuotesPage() {
  return (
    <NewFrame title={old('title')}>
      <NewSpaceGate
        route={quotesRoute}
        name={old('title')}
        opening={old('opening')}
        current="/old/quotes"
      >
        <Quotes />
      </NewSpaceGate>
    </NewFrame>
  )
}

function Quotes() {
  const { quotes, busy, change, error, notice } = useQuotes()
  const [query, setQuery] = useState('')
  const [shown, setShown] = useState(shownAtOnce)
  const found = useMemo(
    () =>
      quotes
        ?.filter((quote) => quoteMatches(quote, query))
        .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1)),
    [quotes, query],
  )
  return (
    <>
      <p className="border-b border-n-line px-4 py-2 text-n-xs text-n-muted">
        {old('lead')}
      </p>
      <div className="border-b border-n-line px-4 py-3">
        <Composer busy={busy || !quotes} onChange={change} />
      </div>
      <p
        role={error ? 'alert' : 'status'}
        className={cn(
          'px-4 text-n-sm',
          error ? 'py-2 text-n-danger' : 'text-n-muted',
          (error || notice) && 'py-2',
        )}
      >
        {error || notice}
      </p>
      <label className="flex items-center gap-2 border-b border-n-line px-4 py-2">
        <Search aria-hidden="true" className="size-4 shrink-0 text-n-muted" />
        <span className="sr-only">{old('search')}</span>
        <input
          type="search"
          className="h-9 min-w-0 flex-1 bg-transparent outline-none placeholder:text-n-muted"
          placeholder={old('search.placeholder')}
          value={query}
          onChange={(event) => {
            setQuery(event.target.value)
            setShown(shownAtOnce)
          }}
        />
      </label>
      {!found ? (
        <p role="status" className="px-4 py-12 text-center text-n-muted">
          {old('opening')}
        </p>
      ) : !found.length ? (
        <p className="px-4 py-12 text-center text-n-muted">
          {quotes?.length ? old('list.none-found') : say('empty')}
        </p>
      ) : (
        <section aria-label={old('list.title')}>
          {query && (
            <p
              aria-live="polite"
              className="border-b border-n-line px-4 py-2 text-n-sm text-n-muted"
            >
              {old('list.count', { count: found.length })}
            </p>
          )}
          {found.slice(0, shown).map((quote) => (
            <QuoteRow
              key={quote.id}
              quote={quote}
              busy={busy}
              onChange={change}
            />
          ))}
          {found.length > shown && (
            <div className="px-4 py-4 text-center">
              <NewButton
                look="secondary"
                className="h-9 px-4 text-n-sm"
                onClick={() => setShown((n) => n + shownAtOnce)}
              >
                {say('more', { count: shownAtOnce })}
              </NewButton>
            </div>
          )}
        </section>
      )}
    </>
  )
}

/**
 * Who said it and what, posted at once; 出典・会話も書く opens the whole
 * form with what was written so far.
 */
function Composer({
  busy,
  onChange,
}: {
  busy: boolean
  onChange: QuoteChange
}) {
  const [speaker, setSpeaker] = useState('')
  const [text, setText] = useState('')
  const [id, setId] = useState(() => crypto.randomUUID())
  const [working, setWorking] = useState(false)
  const [full, setFull] = useState<QuoteDraft>()
  const reset = () => {
    setSpeaker('')
    setText('')
    setId(crypto.randomUUID())
  }
  const empty = !text.trim()
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault()
        if (empty || working) return
        setWorking(true)
        void onChange(
          (quotes) =>
            quotes.add(id, {
              lines: [{ speaker: speaker.trim(), text }],
              source: { title: '', author: '', url: '', bookId: null },
              where: '',
            }),
          { done: say('posted'), failed: old('add-failed') },
        ).then((done) => {
          setWorking(false)
          if (done) reset()
        })
      }}
    >
      <fieldset disabled={busy || working}>
        <label className="block">
          <span className="sr-only">{old('dialog.speaker')}</span>
          <input
            className="h-9 w-full bg-transparent font-bold outline-none placeholder:font-normal placeholder:text-n-muted"
            maxLength={quoteLimits.speaker}
            placeholder={say('composer.speaker')}
            value={speaker}
            onChange={(event) => setSpeaker(event.target.value)}
          />
        </label>
        <label className="block">
          <span className="sr-only">{old('dialog.text')}</span>
          <textarea
            maxLength={quoteLimits.text}
            placeholder={say('composer.text')}
            value={text}
            onChange={(event) => setText(event.target.value)}
            className="block max-h-[50dvh] min-h-[3lh] w-full resize-none bg-transparent py-2 text-n-lg leading-[1.6] [field-sizing:content] outline-none placeholder:text-n-muted"
          />
        </label>
      </fieldset>
      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-n-line pt-2">
        <NewButton
          look="secondary"
          aria-haspopup="dialog"
          disabled={busy || working}
          className="h-9 px-4 text-n-sm"
          onClick={() =>
            setFull({
              ...draftOf(),
              lines: [{ ...blankLine(speaker), text }],
            })
          }
        >
          {say('composer.full')}
        </NewButton>
        <NewButton
          type="submit"
          disabled={busy || working || empty}
          className="h-9 px-4"
        >
          {working ? say('posting') : say('post')}
        </NewButton>
      </div>
      {full && (
        <QuoteFormDialog
          start={full}
          busy={busy}
          onChange={onChange}
          onClose={() => setFull(undefined)}
          onDone={reset}
        />
      )}
    </form>
  )
}
