import { AcquisitionConditionSelect } from '#/components/book-fields/acquisition-condition-select'
import { LocationField } from '#/components/book-fields/location-field'
import { ReadingStatusField } from '#/components/book-fields/reading-status-field'
import { SuggestedInput } from '#/components/book-fields/suggested-input'
import { inputClassName } from '#/components/auth-card'
import { Field } from '#/components/form-field'
import { PriceInput } from '#/components/price-input'
import { Button } from '#/components/ui/button'
import type { IssueDraft } from '#/lib/magazine-draft'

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
      aria-label="登録する号"
      className="mt-6 rounded-2xl border p-4 sm:p-6"
      onSubmit={onSave}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="誌名" required wide>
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
              前に登録した同じ雑誌の号から、誌名・出版社・置き場所を引き継ぎました。
            </span>
          )}
        </Field>
        <Field label="雑誌コード（5桁）" required>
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
          <Field label="年" required>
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
          <Field label="月（号数）" required>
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
        <Field label="号の表示" required>
          <input
            className={inputClassName}
            required
            value={draft.label}
            onChange={(event) =>
              update({ label: event.target.value, labelTyped: true })
            }
          />
        </Field>
        <Field label="出版社（任意）">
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
        <Field label="本体価格（任意）">
          <input
            className={inputClassName}
            inputMode="numeric"
            value={draft.listPrice}
            onChange={(event) => update({ listPrice: event.target.value })}
          />
        </Field>
        <Field label="購入時の状態">
          <AcquisitionConditionSelect
            value={draft.acquisitionCondition}
            onChange={(acquisitionCondition) =>
              update({ acquisitionCondition })
            }
          />
        </Field>
        <Field as="div" label="購入価格（任意）">
          <PriceInput
            label="購入価格（任意）"
            value={draft.price}
            onChange={(price) => update({ price })}
          />
        </Field>
      </div>
      {draft.jan && Number(draft.jan[3]) === 0 && (
        <p className="mt-4 text-xs text-muted-foreground">
          2025年までの雑誌のバーコードは年の下1桁しか持たないため、年を推測しています。違っていれば直してください。
        </p>
      )}
      <div className="mt-6 flex flex-wrap justify-end gap-2">
        <Button type="button" variant="outline" onClick={onCancel}>
          キャンセル
        </Button>
        <Button
          type="submit"
          disabled={saving || !draft.name.trim() || !draft.label.trim()}
        >
          {saving ? '登録中…' : '雑誌を登録'}
        </Button>
      </div>
    </form>
  )
}
