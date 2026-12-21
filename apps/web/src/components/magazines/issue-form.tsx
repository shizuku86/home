import { AcquisitionConditionSelect } from '#/components/book-fields/acquisition-condition-select'
import { LocationField } from '#/components/book-fields/location-field'
import { ReadingStatusField } from '#/components/book-fields/reading-status-field'
import { SuggestedInput } from '#/components/book-fields/suggested-input'
import { inputClassName } from '#/components/auth-card'
import { Field } from '#/components/form-field'
import { PriceInput } from '#/components/price-input'
import { Button } from '#/components/ui/button'
import type { IssueDraft } from '#/lib/magazine-draft'

import { textOf } from '#/lib/text/text'
import magazinesText from '#/text/magazines.gen'

const say = textOf(magazinesText)
/** The issue to register: what the barcode said, and the rest typed. */
export function IssueForm({
  draft,
  names,
  locationNames,
  saving,
  update,
  onSave,
  onCancel,
}: {
  draft: IssueDraft
  /** Magazines registered before, offered while typing the name. */
  names: string[]
  locationNames: string[]
  saving: boolean
  update: (change: Partial<IssueDraft>) => void
  onSave: (event: React.FormEvent) => void
  onCancel: () => void
}) {
  return (
    <form
      aria-label={say('issue-form.aria-label')}
      className="mt-6 rounded-2xl border p-4 sm:p-6"
      onSubmit={onSave}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={say('issue-form.label')} required wide>
          <SuggestedInput
            required
            suggestions={names}
            value={draft.name}
            onChange={(event) =>
              update({ name: event.target.value, fromEarlier: false })
            }
          />
          {draft.fromEarlier && (
            <span className="mt-1.5 block text-xs text-muted-foreground">
              {say('issue-form.span')}
            </span>
          )}
        </Field>
        <Field label={say('issue-form.label-2')} required>
          <input
            className={inputClassName}
            inputMode="numeric"
            maxLength={5}
            required
            pattern="\d{5}"
            readOnly={!!draft.jan}
            value={draft.code}
            onChange={(event) => update({ code: event.target.value })}
          />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label={say('issue-form.label-3')} required>
            <input
              className={inputClassName}
              inputMode="numeric"
              required
              // A new barcode says the year; an old one only its last digit.
              readOnly={!!draft.jan && draft.jan[3] !== '0'}
              value={draft.year}
              onChange={(event) => update({ year: event.target.value })}
            />
          </Field>
          <Field label={say('issue-form.label-4')} required>
            <input
              className={inputClassName}
              inputMode="numeric"
              required
              readOnly={!!draft.jan}
              value={draft.issue}
              onChange={(event) => update({ issue: event.target.value })}
            />
          </Field>
        </div>
        <Field label={say('issue-form.label-5')} required>
          <input
            className={inputClassName}
            required
            value={draft.label}
            onChange={(event) =>
              update({ label: event.target.value, labelTyped: true })
            }
          />
        </Field>
        <Field label={say('issue-form.label-6')}>
          <input
            className={inputClassName}
            value={draft.publisher}
            onChange={(event) => update({ publisher: event.target.value })}
          />
        </Field>
        <ReadingStatusField
          value={draft.readingStatus}
          onChange={(readingStatus) => update({ readingStatus })}
        />
        <LocationField
          value={draft.locationName}
          suggestions={locationNames}
          onChange={(locationName) => update({ locationName })}
        />
        <Field label={say('issue-form.label-7')}>
          <input
            className={inputClassName}
            inputMode="numeric"
            value={draft.listPrice}
            onChange={(event) => update({ listPrice: event.target.value })}
          />
        </Field>
        <Field label={say('issue-form.label-8')}>
          <AcquisitionConditionSelect
            value={draft.acquisitionCondition}
            onChange={(acquisitionCondition) =>
              update({ acquisitionCondition })
            }
          />
        </Field>
        <Field as="div" label={say('issue-form.label-9')}>
          <PriceInput
            label={say('issue-form.label-9')}
            value={draft.price}
            onChange={(price) => update({ price })}
          />
        </Field>
      </div>
      {draft.jan && Number(draft.jan[3]) === 0 && (
        <p className="mt-4 text-xs text-muted-foreground">
          {say('issue-form.p')}
        </p>
      )}
      <div className="mt-6 flex flex-wrap justify-end gap-2">
        <Button type="button" variant="outline" onClick={onCancel}>
          {say('issue-form.button')}
        </Button>
        <Button
          type="submit"
          disabled={saving || !draft.name.trim() || !draft.label.trim()}
        >
          {saving ? say('issue-form.button-2') : say('issue-form.button-3')}
        </Button>
      </div>
    </form>
  )
}
