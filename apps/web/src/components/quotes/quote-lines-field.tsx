import { Plus, X } from 'lucide-react'

import { inputClassName } from '#/components/auth-card'
import { Button } from '#/components/ui/button'
import { quoteLimits } from '#/lib/quotes/quote-types'
import { textOf } from '#/lib/text/text'
import quotesText from '#/text/quotes.gen'
import { blankLine } from './quote-draft'
import type { DraftLine } from './quote-draft'

const say = textOf(quotesText)

/**
 * The lines of a quote: who said what, in order. One line is a quote; more
 * are a dialogue.
 */
export function QuoteLinesField({
  lines,
  onChange,
}: {
  lines: DraftLine[]
  onChange: (lines: DraftLine[]) => void
}) {
  const set = (key: string, change: Partial<DraftLine>) =>
    onChange(
      lines.map((line) => (line.key === key ? { ...line, ...change } : line)),
    )
  return (
    <fieldset>
      <legend className="text-sm font-medium">{say('dialog.lines')}</legend>
      <p className="mt-1 text-xs text-muted-foreground">
        {say('dialog.lines-hint')}
      </p>
      <ol className="mt-3 space-y-4">
        {lines.map((line, index) => (
          <li key={line.key}>
            <fieldset className="rounded-xl border p-3">
              <legend className="px-1 text-xs text-muted-foreground">
                {say('dialog.line', { n: index + 1 })}
              </legend>
              <div className="flex items-end gap-2">
                <label className="block flex-1 text-sm">
                  {say('dialog.speaker')}
                  <input
                    className={`${inputClassName} mt-1`}
                    maxLength={quoteLimits.speaker}
                    placeholder={say('dialog.speaker-placeholder')}
                    value={line.speaker}
                    onChange={(event) =>
                      set(line.key, { speaker: event.target.value })
                    }
                  />
                </label>
                {/* Kept in place (unseen) for one line, so nothing moves. */}
                <Button
                  aria-label={say('dialog.remove-line', { n: index + 1 })}
                  className={lines.length > 1 ? undefined : 'invisible'}
                  disabled={lines.length <= 1}
                  size="icon"
                  type="button"
                  variant="outline"
                  onClick={() =>
                    onChange(lines.filter((other) => other.key !== line.key))
                  }
                >
                  <X />
                </Button>
              </div>
              <label className="mt-2 block text-sm">
                {say('dialog.text')}
                <textarea
                  className={`${inputClassName} mt-1 min-h-20 resize-y leading-relaxed`}
                  maxLength={quoteLimits.text}
                  required={index === 0}
                  value={line.text}
                  onChange={(event) =>
                    set(line.key, { text: event.target.value })
                  }
                />
              </label>
            </fieldset>
          </li>
        ))}
      </ol>
      <Button
        className="mt-3"
        disabled={lines.length >= quoteLimits.lines}
        type="button"
        variant="outline"
        onClick={() => onChange([...lines, blankLine()])}
      >
        <Plus /> {say('dialog.add-line')}
      </Button>
    </fieldset>
  )
}
