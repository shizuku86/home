import { ReadingStatusPicker } from '#/components/book-classification-inputs'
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
          <input
            className={inputClassName}
            required
            list="magazine-names"
            value={draft.name}
            onChange={(event) =>
              update({ name: event.target.value, fromEarlier: false })
            }
          />
          <datalist id="magazine-names">
            {names.map((name) => (
              <option key={name} value={name} />
            ))}
          </datalist>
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
        <Field as="div" label="読書状態" wide>
          <ReadingStatusPicker
            value={draft.readingStatus}
            onChange={(readingStatus) => update({ readingStatus })}
          />
        </Field>
        <Field label="しまっている場所（任意）">
          <input
            className={inputClassName}
            list="magazine-locations"
            value={draft.locationName}
            onChange={(event) => update({ locationName: event.target.value })}
          />
          <datalist id="magazine-locations">
            {locationNames.map((name) => (
              <option key={name} value={name} />
            ))}
          </datalist>
        </Field>
        <Field label="本体価格（任意）">
          <input
            className={inputClassName}
            inputMode="numeric"
            value={draft.listPrice}
            onChange={(event) => update({ listPrice: event.target.value })}
          />
        </Field>
        <Field label="購入時の状態">
          <select
            className={inputClassName}
            value={draft.acquisitionCondition}
            onChange={(event) =>
              update({
                acquisitionCondition: event.target
                  .value as IssueDraft['acquisitionCondition'],
              })
            }
          >
            <option value="unknown">未設定</option>
            <option value="new">新品</option>
            <option value="used">中古</option>
          </select>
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
