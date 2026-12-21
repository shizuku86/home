import { Images, LayoutGrid, Table2 } from 'lucide-react'

import { inputClassName } from '#/components/auth-card'
import { SegmentedControl } from '#/components/ui/segmented-control'
import type { ListDefaults } from '../../../../shared/list-view'
import { bookSorts, ownerSorts } from '../../../../shared/book-order'
import type { BookSort } from '../../../../shared/book-order'

import { textOf } from '#/lib/text/text'
import bookListText from '#/text/book-list.gen'

const say = textOf(bookListText)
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
          {say('view-controls.span')}
        </span>
        <select
          aria-label={say('view-controls.span')}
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
        label={say('view-controls.label')}
        options={[
          { value: 'book', label: say('view-controls.label-2') },
          { value: 'series', label: say('view-controls.label-3') },
        ]}
        value={value.group}
        onChange={(group) => onChange({ group })}
      />
      <SegmentedControl
        className="contents sm:flex"
        disabled={disabled}
        label={say('view-controls.label-4')}
        options={[
          {
            value: 'cover',
            label: say('describe-conditions.add-6'),
            icon: <Images />,
          },
          {
            value: 'card',
            label: say('view-controls.label-5'),
            icon: <LayoutGrid />,
          },
          {
            value: 'table',
            label: say('view-controls.label-6'),
            icon: <Table2 />,
          },
        ]}
        value={value.layout}
        onChange={(layout) => onChange({ layout })}
      />
    </>
  )
}
