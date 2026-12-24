import { useState } from 'react'
import { Link } from '@tanstack/react-router'
import { ExternalLink, Pencil } from 'lucide-react'

import { DeleteRecord } from '#/components/records/delete-record'
import { Button } from '#/components/ui/button'
import type { Quote } from '#/lib/quotes/quote-types'
import type { SealedQuotes } from '#/lib/quotes/sealed-quotes'
import { textOf } from '#/lib/text/text'
import quotesText from '#/text/quotes.gen'
import { QuoteDialog } from './quote-dialog'

const say = textOf(quotesText)

/** The start of a quote, naming it on its buttons. */
function startOf(quote: Quote) {
  const words = [...quote.lines[0].text.replace(/\s+/g, ' ').trim()]
  return words.length > 20 ? `${words.slice(0, 20).join('')}…` : words.join('')
}

/** One quote: its lines, where it is from, and editing or deleting it. */
export function QuoteCard({
  quote,
  busy,
  onChange,
}: {
  quote: Quote
  busy: boolean
  /** Runs a change on the open quotes: true once done. */
  onChange: (
    work: (quotes: SealedQuotes) => Promise<unknown>,
    messages: { done: string; failed: string },
  ) => Promise<boolean>
}) {
  const [editing, setEditing] = useState(false)
  const start = startOf(quote)
  const { source } = quote
  const [only] = quote.lines
  const dialogue = quote.lines.length > 1
  return (
    <article className="px-5 py-4">
      {dialogue ? (
        <dl className="space-y-1.5">
          {quote.lines.map((line, index) => (
            <div className="flex gap-2" key={index}>
              <dt className="shrink-0 font-medium">
                {line.speaker || say('quote.unknown-speaker')}
              </dt>
              <dd className="break-words whitespace-pre-wrap leading-relaxed">
                {line.text}
              </dd>
            </div>
          ))}
        </dl>
      ) : (
        <figure>
          <blockquote className="break-words whitespace-pre-wrap text-lg leading-relaxed">
            {only.text}
          </blockquote>
          {only.speaker && (
            <figcaption className="mt-1.5 text-sm text-muted-foreground">
              — {only.speaker}
            </figcaption>
          )}
        </figure>
      )}
      {(source.title || source.author || quote.where || source.url) && (
        <p className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted-foreground">
          <span className="sr-only">{say('quote.from')}</span>
          {source.title && <cite className="not-italic">{source.title}</cite>}
          {source.author && <span>{source.author}</span>}
          {quote.where && <span>{quote.where}</span>}
          {source.bookId && (
            <Link
              className="underline underline-offset-4"
              params={{ bookId: source.bookId }}
              to="/old/library/$bookId"
            >
              {say('quote.open-book')}
            </Link>
          )}
          {source.url && (
            <a
              className="inline-flex items-center gap-1 underline underline-offset-4"
              href={source.url}
              rel="noreferrer noopener"
              target="_blank"
            >
              {say('quote.open-url')}
              <ExternalLink className="size-3.5" />
            </a>
          )}
        </p>
      )}
      <div className="mt-2 flex justify-end gap-2">
        <Button
          aria-haspopup="dialog"
          aria-label={say('quote.edit-label', { start })}
          disabled={busy}
          size="sm"
          variant="outline"
          onClick={() => setEditing(true)}
        >
          <Pencil /> {say('quote.edit')}
        </Button>
        <DeleteRecord
          busy={busy}
          name={say('quote.label', { start })}
          onDelete={() =>
            onChange((quotes) => quotes.remove(quote), {
              done: say('deleted'),
              failed: say('delete-failed'),
            })
          }
        />
      </div>
      {editing && (
        <QuoteDialog
          busy={busy}
          quote={quote}
          onClose={() => setEditing(false)}
          onSave={(work) =>
            onChange(work, { done: say('saved'), failed: say('save-failed') })
          }
        />
      )}
    </article>
  )
}
