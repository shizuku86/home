import { ViewControls } from '#/components/book-list/view-controls'
import { SettingCheckbox } from '#/components/setting-checkbox'
import { fallbackListDefaults } from '../../../../shared/list-view'
import type { ListDefaults } from '../../../../shared/list-view'

import { textOf } from '#/lib/text/text'
import shelfSettingsText from '#/text/shelf-settings.gen'

const say = textOf(shelfSettingsText)
/**
 * How one list of a shelf opens for others: as each viewer's own
 * defaults, or as the owner chose.
 */
export function ShelfViewChoice({
  label,
  value,
  disabled,
  onChange,
}: {
  /** 本 or 雑誌. */
  label: string
  /** The owner's choice; undefined while it is left to each viewer. */
  value: ListDefaults | undefined
  disabled: boolean
  onChange: (value: ListDefaults | undefined) => void
}) {
  return (
    <div className="grid gap-3">
      <SettingCheckbox
        checked={value !== undefined}
        description={say('shelf-view-choice.description')}
        disabled={disabled}
        title={say('shelf-view-choice.title', { label })}
        onChange={(checked) =>
          onChange(checked ? { ...fallbackListDefaults } : undefined)
        }
      />
      {/* The room stays while unchosen, so nothing below moves. */}
      <div
        aria-hidden={value === undefined}
        aria-label={say('shelf-view-choice.aria-label', { label })}
        className={`ml-7 grid grid-cols-[max-content_minmax(0,1fr)] items-center gap-x-3 gap-y-3 ${value === undefined ? 'invisible' : ''}`}
        role="group"
      >
        <ViewControls
          disabled={disabled || value === undefined}
          shared
          value={value ?? fallbackListDefaults}
          onChange={(patch) =>
            onChange({ ...(value ?? fallbackListDefaults), ...patch })
          }
        />
      </div>
    </div>
  )
}
