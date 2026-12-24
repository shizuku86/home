import { useState } from 'react'
import { Link } from '@tanstack/react-router'
import { ExternalLink, Pencil, Trash2 } from 'lucide-react'

import { Avatar } from '#/components/avatar'
import { postTimeText } from '#/lib/monologue/post-time'
import type { Quote, QuoteLine } from '#/lib/quotes/quote-types'
import { cn } from '#/lib/utils'
import { NewMoreMenu } from '../new-more-menu'
import { QuoteDeleteDialog, QuoteFormDialog } from './quote-dialogs'
import type { QuoteChange } from './quote-dialogs'

import { textOf } from '#/lib/text/text'
import newQuotesText from '#/text/new-quotes.gen'
import quotesText from '#/text/quotes.gen'

const say = textOf(newQuotesText)
const old = textOf(quotesText)

/** The start of a quote, naming it on its buttons. */
export function startOf(quote: Quote) {
  const words = [...quote.lines[0].text.replace(/\s+/g, ' ').trim()]
  return words.length > 20 ? `${words.slice(0, 20).join('')}…` : words.join('')
}

const speakerOf = (line: QuoteLine) =>
  line.speaker || old('quote.unknown-speaker')

/**
 * One quote, as if its speaker had posted it: their icon (the first
 * letter of the name), the name and when it was kept, the words. A
 * dialogue is a thread, each line a post joined to the next. Under it,
 * where it is from; at the top right, ⋯ to edit or delete it.
 */
export function QuoteRow({
  quote,
  busy,
  onChange,
}: {
  quote: Quote
  busy: boolean
  onChange: QuoteChange
}) {
  const [open, setOpen] = useState<'edit' | 'delete'>()
  const close = () => setOpen(undefined)
  const start = startOf(quote)
  const when = postTimeText(quote.createdAt)
  const { source } = quote
  const hasSource = Boolean(
    source.title || source.author || quote.where || source.url || source.bookId,
  )
  const last = quote.lines.length - 1
  return (
    <article
      aria-label={say('quote.label', { start })}
      className="border-b border-n-line px-4 pt-3"
    >
      {quote.lines.map((line, index) => (
        <div key={index} className="flex gap-3">
          <div className="flex flex-col items-center">
            <Avatar
              name={speakerOf(line)}
              url={null}
              className="size-10 bg-n-surface text-n-sm text-n-muted"
            />
            {index < last && (
              <span
                aria-hidden="true"
                className="mt-1 w-0.5 flex-1 bg-n-line"
              />
            )}
          </div>
          <div className={cn('min-w-0 flex-1', index < last ? 'pb-3' : 'pb-2')}>
            <div className="flex min-w-0 items-baseline gap-1 leading-tight">
              <span
                className={cn(
                  'truncate font-bold',
                  !line.speaker && 'text-n-muted',
                )}
              >
                {speakerOf(line)}
              </span>
              {index === 0 && (
                <>
                  <span aria-hidden="true" className="text-n-muted">
                    ·
                  </span>
                  <time
                    dateTime={quote.createdAt}
                    className="shrink-0 text-n-muted"
                  >
                    {when}
                  </time>
                  <NewMoreMenu
                    label={say('quote.more-label', { start })}
                    disabled={busy}
                    className="-my-2 -mr-2 ml-auto"
                    items={[
                      {
                        name: old('quote.edit'),
                        icon: Pencil,
                        onChoose: () => setOpen('edit'),
                      },
                      {
                        name: say('delete'),
                        icon: Trash2,
                        danger: true,
                        onChoose: () => setOpen('delete'),
                      },
                    ]}
                  />
                </>
              )}
            </div>
            <p className="mt-1 leading-[1.6] break-words whitespace-pre-wrap">
              {line.text}
            </p>
          </div>
        </div>
      ))}
      {hasSource && (
        <p
          data-testid="quote-source"
          className="mb-3 ml-[3.25rem] flex flex-wrap items-center gap-x-2 gap-y-1 rounded-md border border-n-line px-3 py-2 text-n-sm text-n-muted"
        >
          <span className="sr-only">{old('quote.from')}</span>
          {source.title && (
            <cite className="font-bold text-n-ink not-italic">
              {source.title}
            </cite>
          )}
          {source.author && <span>{source.author}</span>}
          {quote.where && <span>{quote.where}</span>}
          {source.bookId && (
            <Link
              to="/new/library/$bookId"
              params={{ bookId: source.bookId }}
              className="text-n-accent hover:underline"
            >
              {old('quote.open-book')}
            </Link>
          )}
          {source.url && (
            <a
              href={source.url}
              rel="noreferrer noopener"
              target="_blank"
              className="inline-flex items-center gap-1 text-n-accent hover:underline"
            >
              {old('quote.open-url')}
              <ExternalLink aria-hidden="true" className="size-3.5" />
            </a>
          )}
        </p>
      )}
      {open === 'edit' && (
        <QuoteFormDialog
          quote={quote}
          busy={busy}
          onChange={onChange}
          onClose={close}
        />
      )}
      {open === 'delete' && (
        <QuoteDeleteDialog
          quote={quote}
          name={start}
          onChange={onChange}
          onClose={close}
        />
      )}
    </article>
  )
}
