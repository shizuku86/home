import { useId, useState } from 'react'
import { inputClassName } from '#/components/auth-card'
import { CheckGroup } from '#/components/book-list/check-group'

/**
 * Check boxes for many names (series, labels, publishers, authors): a search box narrows the
 * list, and the most common names show first until the list is opened.
 */
export function SearchableCheckGroup({
  legend,
  counts,
  selected,
  onChange,
}: {
  legend: string
  counts: [string, number][]
  selected: string[]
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
  // Without a search, the most common names, plus any already chosen.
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
  return (
    <CheckGroup
      legend={legend}
      options={listed.map(([value, count]) => ({
        value,
        label: `${value}（${count}）`,
      }))}
      selected={selected}
      onChange={onChange}
    >
      <label className="mt-2 block" htmlFor={id}>
        <span className="sr-only">{legend}を探す</span>
        <input
          className={inputClassName}
          id={id}
          placeholder={`${legend}を探す`}
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
      </label>
      {listed.length < matching.length && (
        <button
          className="mt-2 text-xs underline underline-offset-4"
          type="button"
          onClick={() => setAll(true)}
        >
          ほかの{matching.length - listed.length}件も表示
        </button>
      )}
    </CheckGroup>
  )
}
