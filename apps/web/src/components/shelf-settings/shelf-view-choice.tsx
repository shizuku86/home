import { ViewControls } from '#/components/book-list/view-controls'
import { SettingCheckbox } from '#/components/setting-checkbox'
import { fallbackListDefaults } from '#/lib/book-list/list-defaults'
import type { ListDefaults } from '#/lib/book-list/list-defaults'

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
        description="決めないときは、見る人それぞれの「蔵書の表示」の設定で開きます。"
        disabled={disabled}
        title={`${label}を開いたときの並び順・まとめ方・表示を決める`}
        onChange={(checked) =>
          onChange(checked ? { ...fallbackListDefaults } : undefined)
        }
      />
      {/* The room stays while unchosen, so nothing below moves. */}
      <div
        aria-hidden={value === undefined}
        aria-label={`${label}の見え方`}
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
