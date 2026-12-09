import { Images, LayoutGrid, Table2 } from 'lucide-react'

import { inputClassName } from '#/components/auth-card'
import { SegmentedControl } from '#/components/ui/segmented-control'
import type { ListDefaults } from '#/lib/book-list/list-defaults'
import { bookSorts } from '#/lib/book-list/options'
import type { BookSort } from '#/lib/book-list/options'
import { ownerSorts } from './shared-shelf'

/**
 * 並び順, まとめ方 and 表示, side by side: on a list, and where its
 * defaults are set. `shared` leaves out the sorts by the owner's copies.
 */
export function ViewControls({
  value,
  shared = false,
  disabled,
  onChange,
}: {
  value: ListDefaults
  shared?: boolean
  disabled?: boolean
  onChange: (patch: Partial<ListDefaults>) => void
}) {
  return (
    <>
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
          disabled={disabled}
          value={value.sort}
          onChange={(event) =>
            onChange({ sort: event.target.value as BookSort })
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
        disabled={disabled}
        label="まとめ方"
        options={[
          { value: 'book', label: '1冊ずつ' },
          { value: 'series', label: 'シリーズごと' },
        ]}
        value={value.group}
        onChange={(group) => onChange({ group })}
      />
      <SegmentedControl
        className="contents sm:flex"
        disabled={disabled}
        label="表示"
        options={[
          { value: 'cover', label: '書影', icon: <Images /> },
          { value: 'card', label: 'カード', icon: <LayoutGrid /> },
          { value: 'table', label: '表', icon: <Table2 /> },
        ]}
        value={value.layout}
        onChange={(layout) => onChange({ layout })}
      />
    </>
  )
}
