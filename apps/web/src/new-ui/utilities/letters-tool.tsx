import { useMemo } from 'react'

import { currentLanguage } from '#/lib/text/language'
import { countText } from '#/lib/utilities/count-text'
import { createToolState } from '#/lib/utilities/tool-state'
import { NewButton } from '../new-button'

import { textOf } from '#/lib/text/text'
import newUtilitiesText from '#/text/new-utilities.gen'

const say = textOf(newUtilitiesText)
const written = createToolState('')

/** Counts a text as it is written; it stays in this tab. */
export function LettersTool() {
  const text = written.useValue()
  const counts = useMemo(() => countText(text), [text])
  const number = new Intl.NumberFormat(currentLanguage())
  return (
    <div className="px-4 py-5">
      <dl className="grid grid-cols-2 gap-x-6">
        {(
          [
            ['letters.letters', counts.letters],
            ['letters.without-spaces', counts.withoutSpaces],
            ['letters.lines', counts.lines],
            ['letters.bytes', counts.bytes],
          ] as const
        ).map(([key, count]) => (
          <div key={key} className="border-b border-n-line py-2.5">
            <dt className="text-n-xs text-n-muted">{say(key)}</dt>
            <dd className="text-n-2xl font-bold tabular-nums">
              {number.format(count)}
            </dd>
          </div>
        ))}
      </dl>
      <label className="mt-5 flex flex-col gap-1 text-n-sm">
        {say('letters.field')}
        <textarea
          rows={10}
          value={text}
          onChange={(event) => written.change(() => event.target.value)}
          className="resize-y rounded-md border border-n-line bg-n-bg p-3 text-n-body leading-[1.8] outline-none focus:border-n-accent focus:ring-1 focus:ring-n-accent"
        />
      </label>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
        <p className="text-n-xs text-n-muted">{say('letters.note')}</p>
        <NewButton
          look="secondary"
          className="h-9 px-4 text-n-sm"
          disabled={!text}
          onClick={() => written.change(() => '')}
        >
          {say('letters.clear')}
        </NewButton>
      </div>
    </div>
  )
}
