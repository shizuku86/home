import { useState } from 'react'

import { inputClassName } from '#/components/auth-card'
import { Button } from '#/components/ui/button'
import { localDateTime } from '#/lib/items'
import type { ItemInput } from '#/lib/items'
import type { ItemView } from '#/lib/items/item-types'
import { statuses } from './item-statuses'

import { textOf } from '#/lib/text/text'
import itemsText from '#/text/items.gen'

const say = textOf(itemsText)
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
          setValidation(say('item-form.set-validation'))
          return
        }
        if (value('lifetimeDays') && !value('startedAt')) {
          setValidation(say('item-form.set-validation-2'))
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
        {item ? say('item-form.h2') : say('item-form.h2-2')}
      </h2>
      {validation && (
        <p role="alert" className="mb-4 text-sm text-red-800">
          {validation}
        </p>
      )}
      <fieldset disabled={busy} className="grid gap-4 sm:grid-cols-2">
        <Field label={say('item-form.label')}>
          <input
            className={inputClassName}
            name="name"
            required
            maxLength={300}
            defaultValue={item?.name}
          />
        </Field>
        <Field label={say('item-form.label-2')}>
          <input
            className={inputClassName}
            name="category"
            maxLength={100}
            placeholder={say('item-form.placeholder')}
            defaultValue={item?.category ?? ''}
          />
        </Field>
        <Field label={say('item-form.label-3')}>
          <input
            className={inputClassName}
            name="startedAt"
            type="datetime-local"
            step="0.001"
            defaultValue={localDateTime(item?.startedAt ?? null)}
          />
        </Field>
        <Field label={say('item-form.label-4')}>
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
        <Field label={say('item-form.label-5')}>
          <input
            className={inputClassName}
            name="expiresAt"
            type="datetime-local"
            step="0.001"
            defaultValue={localDateTime(item?.expiresAt ?? null)}
          />
        </Field>
        <Field label={say('item-form.label-6')}>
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
        <Field label={say('item-form.label-7')}>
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
        <Field label={say('item-form.label-8')}>
          <textarea
            className={`${inputClassName} min-h-24 py-2`}
            name="notes"
            maxLength={5000}
            defaultValue={item?.notes ?? ''}
          />
        </Field>
      </fieldset>
      <p className="mt-3 text-xs text-muted-foreground">{say('item-form.p')}</p>
      <div className="mt-5 flex justify-end gap-2">
        <Button
          type="button"
          variant="outline"
          disabled={busy}
          onClick={onCancel}
        >
          {say('item-form.button')}
        </Button>
        <Button type="submit" disabled={busy}>
          {busy ? say('item-form.button-2') : say('item-form.button-3')}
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
