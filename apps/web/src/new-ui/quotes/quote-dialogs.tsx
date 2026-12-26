import { useState } from 'react'
import { Plus, X } from 'lucide-react'

import {
  blankLine,
  draftOf,
  fieldsOfDraft,
} from '#/components/quotes/quote-draft'
import { authorsOf } from '#/components/quotes/book-picker'
import type { QuoteDraft } from '#/components/quotes/quote-draft'
import { quoteFieldsOf, urlOf } from '#/lib/quotes/quote-fields'
import type { Quote } from '#/lib/quotes/quote-types'
import { quoteLimits } from '#/lib/quotes/quote-types'
import type { SealedQuotes } from '#/lib/quotes/sealed-quotes'
import { cn } from '#/lib/utils'
import { NewButton } from '../new-button'
import { NewDialog } from '../new-dialog'
import { QuoteBookPicker } from './quote-book-picker'
import { newFieldLook } from '../new-field-look'

import { textOf } from '#/lib/text/text'
import newQuotesText from '#/text/new-quotes.gen'
import quotesText from '#/text/quotes.gen'

const say = textOf(newQuotesText)
const old = textOf(quotesText)

/** Runs a change on the open quotes: true once done. */
export type QuoteChange = (
  work: (quotes: SealedQuotes) => Promise<unknown>,
  messages: { done: string; failed: string },
) => Promise<boolean>

/**
 * 名言を投稿 / 編集: every line (one, or several for a dialogue), and where
 * it is from. Nothing is kept until 投稿する or 保存する.
 */
export function QuoteFormDialog({
  quote,
  start,
  busy,
  onChange,
  onClose,
  onDone,
}: {
  /** The quote rewritten; a new one without it. */
  quote?: Quote
  /** What the short form held, for a new one. */
  start?: QuoteDraft
  busy: boolean
  onChange: QuoteChange
  onClose: () => void
  /** Once saved. */
  onDone?: () => void
}) {
  const [draft, setDraft] = useState<QuoteDraft>(() => start ?? draftOf(quote))
  const [id] = useState(() => crypto.randomUUID())
  const [working, setWorking] = useState(false)
  const fields = fieldsOfDraft(draft)
  const urlWrong = draft.url.trim() !== '' && !urlOf(draft.url.trim())
  const savable = quoteFieldsOf(fields) !== undefined
  const set = (change: Partial<QuoteDraft>) => setDraft({ ...draft, ...change })
  const setLine = (
    index: number,
    change: { speaker?: string; text?: string },
  ) =>
    set({
      lines: draft.lines.map((line, i) =>
        i === index ? { ...line, ...change } : line,
      ),
    })
  const save = () => {
    if (!savable || working) return
    setWorking(true)
    void onChange(
      (quotes) =>
        quote ? quotes.update(quote, fields) : quotes.add(id, fields),
      quote
        ? { done: old('saved'), failed: old('save-failed') }
        : { done: say('posted'), failed: old('add-failed') },
    ).then((done) => {
      setWorking(false)
      if (!done) return
      onDone?.()
      onClose()
    })
  }
  return (
    <NewDialog
      title={quote ? old('dialog.edit') : say('form.title')}
      closable={!working}
      onClose={onClose}
      footer={
        <NewButton
          disabled={busy || working || !savable}
          className="h-9 px-4"
          onClick={save}
        >
          {working
            ? old('dialog.saving')
            : quote
              ? old('dialog.save')
              : say('post')}
        </NewButton>
      }
    >
      <fieldset disabled={working} className="grid gap-4">
        <div>
          <p className="text-n-sm font-bold">{old('dialog.lines')}</p>
          <p className="text-n-xs text-n-muted">{old('dialog.lines-hint')}</p>
          <ol className="mt-2 grid gap-3">
            {draft.lines.map((line, index) => (
              <li
                key={line.key}
                aria-label={old('dialog.line', { n: index + 1 })}
                className="grid gap-2 rounded-md border border-n-line p-3"
              >
                <div className="flex items-center gap-2">
                  <label className="grid min-w-0 flex-1 gap-1 text-n-xs font-bold text-n-muted">
                    {old('dialog.speaker')}
                    <input
                      className={newFieldLook}
                      maxLength={quoteLimits.speaker}
                      placeholder={old('dialog.speaker-placeholder')}
                      value={line.speaker}
                      onChange={(event) =>
                        setLine(index, { speaker: event.target.value })
                      }
                    />
                  </label>
                  {draft.lines.length > 1 && (
                    <button
                      type="button"
                      aria-label={old('dialog.remove-line', { n: index + 1 })}
                      className="mt-5 grid size-9 shrink-0 place-items-center rounded-full border border-n-line hover:bg-n-surface focus-visible:outline-2 focus-visible:outline-n-accent"
                      onClick={() =>
                        set({
                          lines: draft.lines.filter((_, i) => i !== index),
                        })
                      }
                    >
                      <X aria-hidden="true" className="size-4" />
                    </button>
                  )}
                </div>
                <label className="grid gap-1 text-n-xs font-bold text-n-muted">
                  {old('dialog.text')}
                  <textarea
                    className={cn(
                      newFieldLook,
                      'h-auto min-h-20 py-2 text-n-body [field-sizing:content]',
                    )}
                    maxLength={quoteLimits.text}
                    value={line.text}
                    onChange={(event) =>
                      setLine(index, { text: event.target.value })
                    }
                  />
                </label>
              </li>
            ))}
          </ol>
          {draft.lines.length < quoteLimits.lines && (
            <NewButton
              look="secondary"
              className="mt-2 h-9 px-4 text-n-sm"
              onClick={() => set({ lines: [...draft.lines, blankLine()] })}
            >
              <Plus aria-hidden="true" className="mr-1 size-4" />
              {old('dialog.add-line')}
            </NewButton>
          )}
        </div>
        <div className="grid gap-3">
          <p className="text-n-sm font-bold">{old('dialog.source')}</p>
          {draft.bookId ? (
            <div
              data-testid="quote-book"
              className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-n-line bg-n-surface px-3 py-2"
            >
              <span className="min-w-0 text-n-sm">
                {old('dialog.book-picked', { title: draft.title })}
              </span>
              <NewButton
                look="secondary"
                className="h-8 px-3 text-n-sm"
                onClick={() => set({ bookId: null })}
              >
                {old('dialog.book-unpick')}
              </NewButton>
            </div>
          ) : (
            <QuoteBookPicker
              onPick={(book) =>
                set({
                  bookId: book.id,
                  title: book.title,
                  author: authorsOf(book),
                })
              }
            />
          )}
          <label className="grid gap-1 text-n-xs font-bold text-n-muted">
            {old('dialog.source-title')}
            <input
              className={newFieldLook}
              maxLength={quoteLimits.title}
              placeholder={old('dialog.source-title-placeholder')}
              value={draft.title}
              onChange={(event) => set({ title: event.target.value })}
            />
          </label>
          <label className="grid gap-1 text-n-xs font-bold text-n-muted">
            {old('dialog.source-author')}
            <input
              className={newFieldLook}
              maxLength={quoteLimits.author}
              value={draft.author}
              onChange={(event) => set({ author: event.target.value })}
            />
          </label>
          <label className="grid gap-1 text-n-xs font-bold text-n-muted">
            {old('dialog.source-url')}
            <input
              className={newFieldLook}
              inputMode="url"
              maxLength={quoteLimits.url}
              placeholder="https://"
              aria-invalid={urlWrong || undefined}
              value={draft.url}
              onChange={(event) => set({ url: event.target.value })}
            />
          </label>
          {urlWrong && (
            <p role="alert" className="-mt-2 text-n-xs text-n-danger">
              {old('dialog.source-url-invalid')}
            </p>
          )}
          <label className="grid gap-1 text-n-xs font-bold text-n-muted">
            {old('dialog.where')}
            <input
              className={newFieldLook}
              maxLength={quoteLimits.where}
              placeholder={old('dialog.where-placeholder')}
              value={draft.where}
              onChange={(event) => set({ where: event.target.value })}
            />
          </label>
        </div>
      </fieldset>
    </NewDialog>
  )
}

/** 削除する, asked once more: a quote gone cannot come back. */
export function QuoteDeleteDialog({
  quote,
  name,
  onChange,
  onClose,
}: {
  quote: Quote
  /** The quote as its start, such as 「人生は短い…」. */
  name: string
  onChange: QuoteChange
  onClose: () => void
}) {
  const [deleting, setDeleting] = useState(false)
  return (
    <NewDialog
      title={say('delete.title', { name })}
      closable={!deleting}
      onClose={onClose}
      footer={
        <NewButton
          disabled={deleting}
          className="h-9 bg-n-danger px-4 text-white hover:bg-n-danger hover:opacity-85"
          onClick={() => {
            setDeleting(true)
            void onChange((quotes) => quotes.remove(quote), {
              done: old('deleted'),
              failed: old('delete-failed'),
            }).then((deleted) => {
              setDeleting(false)
              if (deleted) onClose()
            })
          }}
        >
          {deleting ? say('delete.working') : say('delete.confirm')}
        </NewButton>
      }
    >
      <p className="leading-[1.6]">{say('delete.body')}</p>
    </NewDialog>
  )
}
