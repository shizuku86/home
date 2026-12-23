import { useId, useState } from 'react'

import { localDateTime } from '#/lib/items'
import type { ItemInput } from '#/lib/items'
import type { ItemStatus, ItemView } from '#/lib/items/item-types'
import { cn } from '#/lib/utils'
import { newButtonLook } from '../new-button-look'
import { NewChoice } from '../new-choice'
import { NewDialog } from '../new-dialog'
import { newFieldLook } from '../new-field-look'

import { textOf } from '#/lib/text/text'
import newItemsText from '#/text/new-items.gen'

const say = textOf(newItemsText)

const field = cn(newFieldLook, 'h-10 w-full text-n-sm')

/**
 * 品目を登録 / 品目を編集, in a window: nothing is saved until 保存する;
 * while saving it cannot be closed.
 */
export function ItemDialog({
  item,
  busy,
  error,
  onClose,
  onSave,
}: {
  item?: ItemView
  busy: boolean
  /** The last save's failure, said in the window. */
  error: string
  onClose: () => void
  onSave: (input: ItemInput) => void
}) {
  const formId = useId()
  const [status, setStatus] = useState<ItemStatus>(item?.status ?? 'active')
  const [lifetime, setLifetime] = useState(item?.lifetimeDays?.toString() ?? '')
  const [validation, setValidation] = useState('')
  return (
    <NewDialog
      title={item ? say('form.edit') : say('form.add')}
      closable={!busy}
      onClose={onClose}
      footer={
        <button
          type="submit"
          form={formId}
          disabled={busy}
          className={newButtonLook('primary', 'h-9 px-4 text-n-sm')}
        >
          {busy ? say('form.saving') : say('form.save')}
        </button>
      }
    >
      <form
        id={formId}
        className="grid gap-3"
        onSubmit={(event) => {
          event.preventDefault()
          const data = new FormData(event.currentTarget)
          const value = (key: string) => String(data.get(key) ?? '').trim()
          if (!value('name')) {
            setValidation(say('form.name-empty'))
            return
          }
          if (value('lifetimeDays') && !value('startedAt')) {
            setValidation(say('form.lifetime-needs-start'))
            return
          }
          setValidation('')
          const at = (key: string) =>
            value(key) ? new Date(value(key)).toISOString() : null
          onSave({
            name: value('name'),
            category: value('category') || null,
            notes: value('notes') || null,
            startedAt: at('startedAt'),
            expiresAt: at('expiresAt'),
            lifetimeDays: value('lifetimeDays')
              ? Number(value('lifetimeDays'))
              : null,
            reminderLeadDays: Number(value('reminderLeadDays')),
            status,
          })
        }}
      >
        <fieldset disabled={busy} className="grid gap-3 sm:grid-cols-2">
          <Field label={say('form.name')}>
            <input
              name="name"
              required
              maxLength={300}
              defaultValue={item?.name}
              className={field}
            />
          </Field>
          <Field label={say('form.category')}>
            <input
              name="category"
              maxLength={100}
              placeholder={say('form.category-placeholder')}
              defaultValue={item?.category ?? ''}
              className={field}
            />
          </Field>
          <Field label={say('form.started')}>
            <input
              name="startedAt"
              type="datetime-local"
              step="0.001"
              required={lifetime !== ''}
              defaultValue={localDateTime(item?.startedAt ?? null)}
              className={field}
            />
          </Field>
          <Field label={say('form.lifetime')}>
            <input
              name="lifetimeDays"
              type="number"
              min={1}
              max={36500}
              step={1}
              value={lifetime}
              className={field}
              onChange={(event) => setLifetime(event.target.value)}
            />
          </Field>
          <Field label={say('form.expires')}>
            <input
              name="expiresAt"
              type="datetime-local"
              step="0.001"
              defaultValue={localDateTime(item?.expiresAt ?? null)}
              className={field}
            />
          </Field>
          <Field label={say('form.lead-days')}>
            <input
              name="reminderLeadDays"
              type="number"
              required
              min={0}
              max={36500}
              step={1}
              defaultValue={item?.reminderLeadDays ?? 0}
              className={field}
            />
          </Field>
          <div className="sm:col-span-2">
            <NewChoice<ItemStatus>
              legend={say('form.status')}
              options={(['active', 'consumed', 'discarded'] as const).map(
                (value) => ({ value, label: say(`status.${value}`) }),
              )}
              value={status}
              disabled={busy}
              onChange={setStatus}
            />
          </div>
          <Field label={say('form.notes')} wide>
            <textarea
              name="notes"
              maxLength={5000}
              rows={3}
              defaultValue={item?.notes ?? ''}
              className={cn(newFieldLook, 'h-auto w-full py-2 text-n-sm')}
            />
          </Field>
        </fieldset>
        <p className="text-n-xs text-n-muted">{say('form.note')}</p>
        {(validation || error) && (
          <p role="alert" className="text-n-sm text-n-danger">
            {validation || error}
          </p>
        )}
      </form>
    </NewDialog>
  )
}

function Field({
  label,
  wide = false,
  children,
}: {
  label: string
  wide?: boolean
  children: React.ReactNode
}) {
  return (
    <label className={cn('grid gap-1', wide && 'sm:col-span-2')}>
      <span className="text-n-xs font-bold text-n-muted">{label}</span>
      {children}
    </label>
  )
}
