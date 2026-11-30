import { inputClassName } from '#/components/auth-card'
import { SegmentedControl } from '#/components/ui/segmented-control'

/** Why a copy has no price: none at all, or not known. */
export type PriceStatus = 'none' | 'unknown'

/**
 * A price as typed: yen (the box may still be empty: 未入力), 価格なし for
 * a copy that had none (a gift, a school textbook), or 価格不明 for one
 * that cost something no one remembers.
 */
export interface PriceDraft {
  kind: 'amount' | PriceStatus
  text: string
}

/** What the API takes: yen, `none`, `unknown`, or null for 未入力. */
export type PriceValue = number | PriceStatus | null

export const emptyPrice: PriceDraft = { kind: 'amount', text: '' }

export function priceDraft(
  price: number | null | undefined,
  status: PriceStatus | null | undefined,
): PriceDraft {
  if (status) return { kind: status, text: '' }
  return { kind: 'amount', text: price == null ? '' : String(price) }
}

export function priceValue(draft: PriceDraft): PriceValue {
  if (draft.kind !== 'amount') return draft.kind
  return draft.text.trim() ? Number(draft.text) : null
}

/** `880円`, `価格なし`, `価格不明`, or `未入力`. */
export function formatPrice(value: PriceValue) {
  if (value === 'none') return '価格なし'
  if (value === 'unknown') return '価格不明'
  if (value == null) return '未入力'
  return `${value.toLocaleString('ja-JP')}円`
}

/**
 * Whether the copy had a price is chosen first; the yen box is used only
 * for 金額. 価格なし and 価格不明 are settled answers, so those copies never
 * show among the new books whose price is still to be entered.
 */
export function PriceInput({
  label,
  value,
  onChange,
}: {
  /** The accessible name of the yen box. */
  label: string
  value: PriceDraft
  onChange: (value: PriceDraft) => void
}) {
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
      <SegmentedControl
        label="価格の有無"
        labelHidden
        options={[
          { value: 'amount', label: '金額' },
          { value: 'none', label: '価格なし' },
          { value: 'unknown', label: '価格不明' },
        ]}
        value={value.kind}
        onChange={(kind) => onChange({ ...value, kind })}
      />
      <input
        aria-label={label}
        className={`${inputClassName} w-32 tabular-nums`}
        disabled={value.kind !== 'amount'}
        inputMode="numeric"
        min="0"
        placeholder={value.kind === 'amount' ? '円' : ''}
        type="number"
        value={value.kind === 'amount' ? value.text : ''}
        onChange={(event) => onChange({ ...value, text: event.target.value })}
      />
    </div>
  )
}
