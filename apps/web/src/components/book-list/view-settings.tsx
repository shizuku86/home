import type { ListDefaults } from '../../../../shared/list-view'
import { SaveListDefaults } from './save-list-defaults'
import { ViewControls } from './view-controls'

import { textOf } from '#/lib/text/text'
import bookListText from '#/text/book-list.gen'

const say = textOf(bookListText)
/**
 * 並び順, まとめ方 and 表示: how the list is shown now (`current`, from the
 * address or the user's `defaults`), and on the user's own list the way
 * to keep it as their defaults.
 */
export function ViewSettings({
  current,
  defaults,
  shared,
  onChange,
  onSaveDefaults,
}: {
  current: ListDefaults
  defaults: ListDefaults
  shared: boolean
  onChange: (patch: Partial<ListDefaults>) => void
  /** Absent on someone else's shelf. */
  onSaveDefaults?: (defaults: ListDefaults) => Promise<void>
}) {
  return (
    <div
      aria-label={say('view-settings.aria-label')}
      // On phones the names line up in one column; wider screens use a row.
      className="mt-3 grid grid-cols-[max-content_minmax(0,1fr)] items-center gap-x-3 gap-y-2 sm:flex sm:flex-wrap sm:gap-x-5"
      role="group"
    >
      <ViewControls shared={shared} value={current} onChange={onChange} />
      {onSaveDefaults && (
        <SaveListDefaults
          current={current}
          defaults={defaults}
          onSave={onSaveDefaults}
        />
      )}
    </div>
  )
}
