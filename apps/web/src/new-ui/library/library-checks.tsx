import { useId, useState } from 'react'
import { Check } from 'lucide-react'

import { cn } from '#/lib/utils'
import { newFieldLook } from '../new-field-look'

import { textOf } from '#/lib/text/text'
import newLibraryText from '#/text/new-library.gen'

const say = textOf(newLibraryText)

/**
 * Choices any number of which may be on, as chips: each is a check box
 * underneath, with ✓ while chosen. Pressing a chip only adds or removes
 * its own value.
 */
export function NewCheckGroup({
  legend,
  options,
  selected,
  onChange,
  children,
}: {
  legend: string
  options: { value: string; label: string }[]
  selected: readonly string[]
  onChange: (values: string[]) => void
  children?: React.ReactNode
}) {
  const toggle = (value: string, checked: boolean) =>
    onChange(
      checked
        ? [...selected, value]
        : selected.filter((item) => item !== value),
    )
  return (
    <fieldset className="min-w-0 border-b border-n-line py-4 last:border-b-0">
      <legend className="float-left w-full text-n-sm font-bold">
        {legend}
      </legend>
      {children}
      <div className="clear-both flex flex-wrap gap-2 pt-2">
        {options.map((option) => {
          const checked = selected.includes(option.value)
          return (
            <label
              key={option.value}
              className={cn(
                'relative inline-flex min-h-8 cursor-pointer items-center gap-1 rounded-full border px-3 text-n-sm has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-n-accent',
                checked
                  ? 'border-n-ink bg-n-ink text-n-bg'
                  : 'border-n-line hover:bg-n-surface',
              )}
            >
              <input
                type="checkbox"
                className="sr-only"
                checked={checked}
                onChange={(event) => toggle(option.value, event.target.checked)}
              />
              {checked && <Check aria-hidden="true" className="size-3.5" />}
              {option.label}
            </label>
          )
        })}
      </div>
    </fieldset>
  )
}

/**
 * Chips for many names (series, labels, publishers, authors): a box
 * narrows them, and without it the most common show first, with the
 * rest one press away. Chosen names always show.
 */
export function NewNameChecks({
  legend,
  counts,
  selected,
  onChange,
}: {
  legend: string
  counts: [string, number][]
  selected: readonly string[]
  onChange: (values: string[]) => void
}) {
  const id = useId()
  const [query, setQuery] = useState('')
  const [all, setAll] = useState(false)
  const words = query.normalize('NFKC').toLowerCase().trim()
  const matching = counts.filter(
    ([name]) =>
      selected.includes(name) ||
      !words ||
      name.normalize('NFKC').toLowerCase().includes(words),
  )
  const limit = 12
  const top = new Set(
    [...matching]
      .sort(([, a], [, b]) => b - a)
      .slice(0, limit)
      .map(([name]) => name),
  )
  const listed =
    all || words || matching.length <= limit
      ? matching
      : matching.filter(([name]) => top.has(name) || selected.includes(name))
  if (!counts.length) return null
  return (
    <NewCheckGroup
      legend={legend}
      options={listed.map(([name, count]) => ({
        value: name,
        label: say('name-count', { name, count: count.toLocaleString() }),
      }))}
      selected={selected}
      onChange={onChange}
    >
      {counts.length > limit && (
        <label htmlFor={id} className="clear-both block pt-2">
          <span className="sr-only">{say('find', { legend })}</span>
          <input
            id={id}
            type="search"
            className={cn(newFieldLook, 'h-9 w-full text-n-sm')}
            placeholder={say('find', { legend })}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        </label>
      )}
      {listed.length < matching.length && (
        // Under the chips would move as they change: kept above them.
        <button
          type="button"
          className="clear-both mt-2 block text-n-xs text-n-accent hover:underline"
          onClick={() => setAll(true)}
        >
          {say('more', { count: matching.length - listed.length })}
        </button>
      )}
    </NewCheckGroup>
  )
}
