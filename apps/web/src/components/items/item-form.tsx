import { useState } from 'react'

import { inputClassName } from '#/components/auth-card'
import { Button } from '#/components/ui/button'
import { localDateTime } from '#/lib/items'
import type { ItemInput } from '#/lib/items'
import type { ItemView } from '#/lib/items/item-types'
import { statuses } from './item-statuses'

/** The form for a new or saved item. */
export function ItemForm({
  item,
  busy,
  onCancel,
  onSave,
}: {
  item?: ItemView
  busy: boolean
  onCancel: () => void
  onSave: (input: ItemInput) => void
}) {
  const [validation, setValidation] = useState('')
  return (
    <form
      className="mt-6 rounded-2xl border p-5"
      onSubmit={(event) => {
        event.preventDefault()
        const data = new FormData(event.currentTarget)
        const value = (key: string) => String(data.get(key) ?? '').trim()
        if (!value('name')) {
          setValidation('品名を入力してください。')
          return
        }
        if (value('lifetimeDays') && !value('startedAt')) {
          setValidation('使用日数を指定する場合は使用開始日時が必要です。')
          return
        }
        setValidation('')
        onSave({
          name: value('name'),
          category: value('category') || null,
          notes: value('notes') || null,
          startedAt: value('startedAt')
            ? new Date(value('startedAt')).toISOString()
            : null,
          expiresAt: value('expiresAt')
            ? new Date(value('expiresAt')).toISOString()
            : null,
          lifetimeDays: value('lifetimeDays')
            ? Number(value('lifetimeDays'))
            : null,
          reminderLeadDays: Number(value('reminderLeadDays')),
          status: value('status') as ItemInput['status'],
        })
      }}
    >
      <h2 className="mb-4 text-lg font-semibold">
        {item ? '品目を編集' : '品目を登録'}
      </h2>
      {validation && (
        <p role="alert" className="mb-4 text-sm text-red-800">
          {validation}
        </p>
      )}
      <fieldset disabled={busy} className="grid gap-4 sm:grid-cols-2">
        <Field label="品名">
          <input
            className={inputClassName}
            name="name"
            required
            maxLength={300}
            defaultValue={item?.name}
          />
        </Field>
        <Field label="分類（任意）">
          <input
            className={inputClassName}
            name="category"
            maxLength={100}
            placeholder="タオル、食品など"
            defaultValue={item?.category ?? ''}
          />
        </Field>
        <Field label="使用開始日時（任意）">
          <input
            className={inputClassName}
            name="startedAt"
            type="datetime-local"
            step="0.001"
            defaultValue={localDateTime(item?.startedAt ?? null)}
          />
        </Field>
        <Field label="使用日数（任意）">
          <input
            className={inputClassName}
            name="lifetimeDays"
            type="number"
            min={1}
            max={36500}
            step={1}
            defaultValue={item?.lifetimeDays ?? ''}
            onChange={(event) => {
              const start = event.currentTarget.form?.elements.namedItem(
                'startedAt',
              ) as HTMLInputElement | null
              if (start) start.required = event.target.value !== ''
            }}
          />
        </Field>
        <Field label="期限日時（任意）">
          <input
            className={inputClassName}
            name="expiresAt"
            type="datetime-local"
            step="0.001"
            defaultValue={localDateTime(item?.expiresAt ?? null)}
          />
        </Field>
        <Field label="何日前に通知するか">
          <input
            className={inputClassName}
            name="reminderLeadDays"
            type="number"
            required
            min={0}
            max={36500}
            step={1}
            defaultValue={item?.reminderLeadDays ?? 0}
          />
        </Field>
        <Field label="状態">
          <select
            className={inputClassName}
            name="status"
            defaultValue={item?.status ?? 'active'}
          >
            {Object.entries(statuses).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </Field>
        <Field label="メモ（任意）">
          <textarea
            className={`${inputClassName} min-h-24 py-2`}
            name="notes"
            maxLength={5000}
            defaultValue={item?.notes ?? ''}
          />
        </Field>
      </fieldset>
      <p className="mt-3 text-xs text-muted-foreground">
        日時は端末のタイムゾーンで入力・表示します。期限なしでも登録できます。予定や状態を変更すると通知の確認済み状態が解除されます。
      </p>
      <div className="mt-5 flex justify-end gap-2">
        <Button
          type="button"
          variant="outline"
          disabled={busy}
          onClick={onCancel}
        >
          キャンセル
        </Button>
        <Button type="submit" disabled={busy}>
          {busy ? '保存中…' : '保存'}
        </Button>
      </div>
    </form>
  )
}
function Field({
  label,
  children,
}: {
  label: string
  children: React.ReactNode
}) {
  return (
    <label>
      <span className="mb-1.5 block text-sm font-medium">{label}</span>
      {children}
    </label>
  )
}
