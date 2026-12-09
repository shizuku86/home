import { Images, LayoutGrid, Table2 } from 'lucide-react'

import { inputClassName } from '#/components/auth-card'
import { SegmentedControl } from '#/components/ui/segmented-control'
import type { BookListView } from '#/lib/book-list/book-list-view'
import { bookSorts, defaultSort } from '#/lib/book-list/options'
import type { BookLayout, BookSort } from '#/lib/book-list/options'
import { ownerSorts } from './shared-shelf'

/** 並び順, まとめ方 and 表示: how the list is shown. */
export function ViewSettings({
  view,
  layout,
  shared,
  set,
}: {
  view: BookListView
  layout: BookLayout
  shared: boolean
  set: (patch: Partial<BookListView>) => void
}) {
  return (
    <div
      aria-label="表示の設定"
      // On phones the names line up in one column; wider screens use a row.
      className="mt-3 grid grid-cols-[max-content_minmax(0,1fr)] items-center gap-x-3 gap-y-2 sm:flex sm:flex-wrap sm:gap-x-5"
      role="group"
    >
      <div className="contents sm:flex sm:items-center sm:gap-2">
        <span
          aria-hidden="true"
          className="shrink-0 text-xs font-medium text-muted-foreground"
        >
          並び順
        </span>
        <select
          aria-label="並び順"
          className={`${inputClassName} h-9 w-auto max-w-full min-w-0 justify-self-start`}
          value={view.sort ?? defaultSort}
          onChange={(event) =>
            set({
              sort:
                event.target.value === defaultSort
                  ? undefined
                  : (event.target.value as BookSort),
            })
          }
        >
          {Object.entries(bookSorts)
            .filter(([sort]) => !shared || !ownerSorts.has(sort as BookSort))
            .map(([sort, label]) => (
              <option key={sort} value={sort}>
                {label}
              </option>
            ))}
        </select>
      </div>
      <SegmentedControl
        className="contents sm:flex"
        label="まとめ方"
        options={[
          { value: 'series', label: 'シリーズごと' },
          { value: 'book', label: '1冊ずつ' },
        ]}
        value={view.ungrouped ? 'book' : 'series'}
        onChange={(value) => set({ ungrouped: value === 'book' || undefined })}
      />
      <SegmentedControl
        className="contents sm:flex"
        label="表示"
        options={[
          { value: 'cover', label: '書影', icon: <Images /> },
          { value: 'card', label: 'カード', icon: <LayoutGrid /> },
          { value: 'table', label: '表', icon: <Table2 /> },
        ]}
        value={layout}
        onChange={(value) => set({ layout: value })}
      />
    </div>
  )
}
