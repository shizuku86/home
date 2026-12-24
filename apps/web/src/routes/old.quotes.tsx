import { createFileRoute } from '@tanstack/react-router'
import { useMemo, useState } from 'react'
import { Plus } from 'lucide-react'

import { inputClassName } from '#/components/auth-card'
import { Loading } from '#/components/loading'
import { QuoteCard } from '#/components/quotes/quote-card'
import { QuoteDialog } from '#/components/quotes/quote-dialog'
import { useQuotes } from '#/components/quotes/use-quotes'
import { RecordMessages } from '#/components/records/record-messages'
import { SpaceGate } from '#/components/space-gate'
import { Button } from '#/components/ui/button'
import { quoteMatches } from '#/lib/quotes/quote-search'
import { quotesRoute } from '#/lib/quotes/quotes-route'
import { textOf } from '#/lib/text/text'
import commonText from '#/text/common.gen'
import quotesText from '#/text/quotes.gen'

const say = textOf(quotesText)
const common = textOf(commonText)

export const Route = createFileRoute('/old/quotes')({ component: GatedQuotes })

/** Quotes shown at once; more on request. */
const shownAtOnce = 30

function GatedQuotes() {
  return (
    <SpaceGate
      route={quotesRoute}
      title={say('title')}
      opening={say('opening')}
    >
      <Quotes />
    </SpaceGate>
  )
}

function Quotes() {
  const { quotes, busy, change, ...list } = useQuotes()
  const [adding, setAdding] = useState(false)
  const [query, setQuery] = useState('')
  const [shown, setShown] = useState(shownAtOnce)
  const found = useMemo(
    () => quotes?.filter((quote) => quoteMatches(quote, query)),
    [quotes, query],
  )
  return (
    <main className="mx-auto max-w-2xl px-5 py-8 sm:px-6 sm:py-12">
      <h1 className="text-3xl font-semibold">{say('title')}</h1>
      <p className="mt-2 text-sm text-muted-foreground">{say('lead')}</p>
      <Button
        aria-haspopup="dialog"
        className="mt-6"
        disabled={busy || !quotes}
        onClick={() => setAdding(true)}
      >
        <Plus /> {say('add')}
      </Button>
      {adding && (
        <QuoteDialog
          busy={busy}
          onClose={() => setAdding(false)}
          onSave={(work) =>
            change(work, { done: say('added'), failed: say('add-failed') })
          }
        />
      )}
      <RecordMessages error={list.error} notice={list.notice} />
      <section className="mt-8" aria-label={say('list.title')}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-xl font-semibold">{say('list.title')}</h2>
          <Button
            variant="outline"
            disabled={busy}
            onClick={() => void list.reload()}
          >
            {common('list.reload')}
          </Button>
        </div>
        <label className="mt-4 block text-sm">
          {say('search')}
          <input
            className={`${inputClassName} mt-1`}
            placeholder={say('search.placeholder')}
            type="search"
            value={query}
            onChange={(event) => {
              setQuery(event.target.value)
              setShown(shownAtOnce)
            }}
          />
        </label>
        {!found ? (
          <Loading className="mt-4" />
        ) : !found.length ? (
          <p className="mt-4 rounded-2xl border border-dashed p-8 text-center text-muted-foreground">
            {quotes?.length ? say('list.none-found') : say('list.empty')}
          </p>
        ) : (
          <>
            <p
              className="mt-3 text-sm text-muted-foreground"
              aria-live="polite"
            >
              {say('list.count', { count: found.length })}
            </p>
            <ul className="mt-2 divide-y rounded-2xl border">
              {found.slice(0, shown).map((quote) => (
                <li key={quote.id}>
                  <QuoteCard busy={busy} quote={quote} onChange={change} />
                </li>
              ))}
            </ul>
            {found.length > shown && (
              <Button
                className="mt-4"
                variant="outline"
                onClick={() => setShown((n) => n + shownAtOnce)}
              >
                {common('list.more', { count: shownAtOnce })}
              </Button>
            )}
          </>
        )}
      </section>
    </main>
  )
}
