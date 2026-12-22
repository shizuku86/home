import { useId } from 'react'

import { cn } from '#/lib/utils'
import { textSizes } from './text-size'
import type { TextSize } from './text-size'
import { chooseTextSize, useTextSize } from './use-text-size'

import { textOf } from '#/lib/text/text'
import newSettingsText from '#/text/new-settings.gen'

const say = textOf(newSettingsText)

/**
 * The text size, chosen among a few (radio buttons in one frame, the one
 * chosen filled), with a post written in it to see it by.
 */
export function TextSizeChoice() {
  const size = useTextSize()
  // The page can show it twice (beside the list, and alone when narrow).
  const group = useId()
  return (
    <div className="px-4 py-4">
      <fieldset>
        <legend className="text-n-lg font-bold">{say('text-size')}</legend>
        <div className="mt-3 flex rounded-full border border-n-line p-1">
          {(Object.keys(textSizes) as TextSize[]).map((option) => (
            <label
              key={option}
              className={cn(
                'flex h-9 flex-1 cursor-pointer items-center justify-center rounded-full text-n-sm has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-n-accent',
                option === size
                  ? 'bg-n-ink font-bold text-n-bg'
                  : 'hover:bg-n-surface',
              )}
            >
              <input
                type="radio"
                name={group}
                value={option}
                checked={option === size}
                onChange={() => chooseTextSize(option)}
                className="sr-only"
              />
              {say(`text-size.${option}`)}
            </label>
          ))}
        </div>
      </fieldset>
      <p className="mt-2 text-n-xs text-n-muted">{say('text-size.note')}</p>
      <h3 className="mt-6 text-n-xs font-bold text-n-muted">
        {say('preview')}
      </h3>
      <div className="mt-2 flex gap-3 rounded-2xl border border-n-line p-4">
        <span
          aria-hidden="true"
          className="size-10 shrink-0 rounded-full bg-n-line"
        />
        <div className="min-w-0">
          <p className="leading-tight">
            <span className="font-bold">{say('preview.name')}</span>{' '}
            <span className="text-n-muted">
              {say('preview.handle')} · {say('preview.time')}
            </span>
          </p>
          <p className="mt-1 leading-[1.6]">{say('preview.text')}</p>
        </div>
      </div>
    </div>
  )
}
