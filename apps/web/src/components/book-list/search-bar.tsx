import { ListFilter, Search } from 'lucide-react'

import { inputClassName } from '#/components/auth-card'
import { Button } from '#/components/ui/button'
import type { useSearchQuery } from './use-search-query'

import { textOf } from '#/lib/text/text'
import bookListText from '#/text/book-list.gen'

const say = textOf(bookListText)
/** The search box, and the button that opens the filters. */
export function SearchBar({
  input,
  filterCount,
  onFilters,
}: {
  input: ReturnType<typeof useSearchQuery>['input']
  filterCount: number
  onFilters: () => void
}) {
  return (
    <div className="mt-4 flex flex-wrap gap-2" role="search">
      <label className="relative block min-w-0 flex-[1_1_16rem]">
        <span className="sr-only">{say('search-bar.span')}</span>
        <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
        <input
          className={`${inputClassName} pl-9`}
          type="search"
          placeholder={say('search-bar.placeholder')}
          {...input}
        />
      </label>
      <Button
        aria-haspopup="dialog"
        className="h-auto min-h-10"
        variant="outline"
        onClick={onFilters}
      >
        <ListFilter /> {say('search-bar.button')}
        {filterCount > 0 && (
          <span className="rounded-full bg-primary px-1.5 text-xs text-primary-foreground tabular-nums">
            {filterCount}
          </span>
        )}
      </Button>
    </div>
  )
}
