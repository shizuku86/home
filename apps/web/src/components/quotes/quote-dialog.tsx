import { useState } from 'react'

import { Button } from '#/components/ui/button'
import { Dialog } from '#/components/ui/dialog'
import type { Quote } from '#/lib/quotes/quote-types'
import type { SealedQuotes } from '#/lib/quotes/sealed-quotes'
import { textOf } from '#/lib/text/text'
import quotesText from '#/text/quotes.gen'
import { draftOf, fieldsOfDraft, savable } from './quote-draft'
import { QuoteLinesField } from './quote-lines-field'
import { QuoteSourceFields } from './quote-source-fields'

const say = textOf(quotesText)

/** Writing a new quote, or rewriting one, in a window over the page. */
export function QuoteDialog({
  quote,
  busy,
  onSave,
  onClose,
}: {
  /** The quote rewritten; none for a new one. */
  quote?: Quote
  busy: boolean
  /** Runs the saving on the open quotes: true once done. */
  onSave: (work: (quotes: SealedQuotes) => Promise<unknown>) => Promise<boolean>
  onClose: () => void
}) {
  const [draft, setDraft] = useState(() => draftOf(quote))
  // A new quote's id, the same on each try: one whose answer was lost is
  // not kept twice.
  const [id] = useState(() => quote?.id ?? crypto.randomUUID())
  const [saving, setSaving] = useState(false)
  const formId = `quote-${id}`
  const ready = savable(draft)
  return (
    <Dialog
      open
      closable={!saving}
      title={quote ? say('dialog.edit') : say('dialog.add')}
      onClose={onClose}
      footer={
        <Button form={formId} type="submit" disabled={busy || !ready}>
          {saving ? say('dialog.saving') : say('dialog.save')}
        </Button>
      }
    >
      <form
        className="space-y-6"
        id={formId}
        onSubmit={(event) => {
          event.preventDefault()
          if (!ready) return
          const fields = fieldsOfDraft(draft)
          setSaving(true)
          void onSave((quotes) =>
            quote ? quotes.update(quote, fields) : quotes.add(id, fields),
          ).then((done) => {
            setSaving(false)
            if (done) onClose()
          })
        }}
      >
        <fieldset className="space-y-6" disabled={busy}>
          <QuoteLinesField
            lines={draft.lines}
            onChange={(lines) => setDraft((now) => ({ ...now, lines }))}
          />
          <QuoteSourceFields
            draft={draft}
            onChange={(change) => setDraft((now) => ({ ...now, ...change }))}
          />
        </fieldset>
      </form>
    </Dialog>
  )
}
