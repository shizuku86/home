import { useState } from 'react'

import { Button } from '#/components/ui/button'
import { errorText } from '#/lib/error-text'
import { sameListDefaults } from '#/lib/book-list/list-defaults'
import type { ListDefaults } from '#/lib/book-list/list-defaults'

/**
 * Keeps the list's 並び順, まとめ方 and 表示 as the user's defaults, so the
 * list opens that way from now on. Nothing to do while they already are.
 */
export function SaveListDefaults({
  current,
  defaults,
  onSave,
}: {
  current: ListDefaults
  defaults: ListDefaults
  onSave: (defaults: ListDefaults) => Promise<void>
}) {
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState<ListDefaults>()
  const [error, setError] = useState<string>()
  const isDefault = sameListDefaults(current, defaults)

  async function save() {
    setSaving(true)
    setError(undefined)
    try {
      await onSave(current)
      setSaved(current)
    } catch (cause) {
      setError(errorText(cause))
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="col-span-2 flex flex-wrap items-center gap-2 sm:col-auto">
      <Button
        disabled={isDefault || saving}
        size="sm"
        type="button"
        variant="outline"
        onClick={() => void save()}
      >
        {saving ? '保存中…' : '今の表示を既定にする'}
      </Button>
      <p aria-live="polite" className="text-xs">
        {error ? (
          <span className="text-destructive">{error}</span>
        ) : saved && isDefault && sameListDefaults(saved, current) ? (
          <span className="text-muted-foreground">既定にしました。</span>
        ) : null}
      </p>
    </div>
  )
}
