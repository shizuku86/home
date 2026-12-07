import { BookOpen } from 'lucide-react'
import { AuthorInput } from '#/components/author-input'
import { inputClassName } from '#/components/auth-card'
import {
  GenrePicker,
  ReadingStatusPicker,
} from '#/components/book-classification-inputs'
import type { BookSuggestions } from '#/components/book-detail/types'
import { CoverImage } from '#/components/cover-image'
import { Field } from '#/components/form-field'
import { PriceInput } from '#/components/price-input'
import { TagInput } from '#/components/tag-input'
import { Button } from '#/components/ui/button'
import { looksLikePriceCode } from '../../../../shared/price-code'
import { RegistrationDetails } from './registration-details'
import { priceFromCode } from './registration-draft'
import type { RegistrationDraft } from './registration-draft'
import type { useBookRegistration } from './use-book-registration'

/** The form for a new book, filled from the catalog or by hand. */
export function RegistrationForm({
  registration,
  suggestions,
}: {
  registration: ReturnType<typeof useBookRegistration>
  suggestions: BookSuggestions
}) {
  const { draft, update } = registration
  return (
    <form
      className="mt-6 rounded-2xl border p-4 sm:p-6"
      onSubmit={(event) => {
        event.preventDefault()
        void registration.save()
      }}
    >
      <div className="grid gap-6 md:grid-cols-[140px_1fr]">
        <div className="mx-auto aspect-[2/3] w-28 overflow-hidden rounded-lg bg-muted md:w-full">
          {draft.coverImageUrl ? (
            <CoverImage
              className="h-full w-full object-cover"
              sources={[draft.coverImageUrl]}
              alt="表紙プレビュー"
            />
          ) : (
            <div className="flex h-full items-center justify-center text-muted-foreground">
              <BookOpen className="size-10" />
            </div>
          )}
        </div>
        <div className="grid content-start gap-4 sm:grid-cols-2">
          <Field label="タイトル" required wide>
            <input
              className={inputClassName}
              required
              value={draft.title}
              onChange={(event) => update('title', event.target.value)}
            />
          </Field>
          <Field as="div" label="著者" wide>
            <AuthorInput
              id="book-authors"
              authors={draft.authors}
              suggestions={suggestions.authors}
              onChange={(authors) => update('authors', authors)}
            />
            {registration.authorsFromSeries ? (
              <p
                className="mt-1.5 text-xs text-muted-foreground"
                data-testid="authors-from-series"
              >
                同じシリーズの前の巻から、著者と役割を引き継ぎました。
              </p>
            ) : (
              suggestions.series.includes(draft.seriesName.trim()) && (
                <Button
                  className="mt-2"
                  size="sm"
                  type="button"
                  variant="outline"
                  onClick={() => void registration.applySeriesAuthors()}
                >
                  前の巻の著者を使う
                </Button>
              )
            )}
          </Field>
          <Field label="シリーズ（任意）">
            <input
              className={inputClassName}
              list="book-series-options"
              placeholder="既存から選択、または新規入力"
              value={draft.seriesName}
              onChange={(event) =>
                registration.changeSeries(event.target.value)
              }
            />
            <datalist id="book-series-options">
              {suggestions.series.map((name) => (
                <option key={name} value={name} />
              ))}
            </datalist>
          </Field>
          <Field label="巻数・巻名（任意）">
            <input
              className={inputClassName}
              placeholder="1、上、下 など"
              value={draft.volumeNumber}
              onChange={(event) => update('volumeNumber', event.target.value)}
            />
          </Field>
          <Field label="レーベル（任意）">
            <input
              className={inputClassName}
              placeholder="角川文庫、ジャンプコミックス など"
              value={draft.label}
              onChange={(event) => update('label', event.target.value)}
            />
          </Field>
          <Field label="レーベル番号（任意）">
            <input
              className={inputClassName}
              placeholder="す-12-01、KCA437-1 など"
              value={draft.labelNumber}
              onChange={(event) => update('labelNumber', event.target.value)}
            />
          </Field>
          {registration.seriesSource &&
            (draft.seriesName || draft.volumeNumber) && (
              <p
                className="-mt-2 flex items-center gap-1 text-xs text-muted-foreground sm:col-span-2"
                data-testid="series-source-note"
              >
                シリーズと巻数は書誌データから自動で入力しました。
                違っていたら直してください。
              </p>
            )}
          <Field as="div" label="読書状態" wide>
            <ReadingStatusPicker
              value={draft.readingStatus}
              onChange={(status) => update('readingStatus', status)}
            />
          </Field>
          <Field as="div" label="ジャンル（複数可）" wide>
            <GenrePicker
              value={draft.genres}
              onChange={registration.chooseGenres}
            />
          </Field>
          <Field label="しまっている場所（任意）">
            <input
              className={inputClassName}
              list="book-location-options"
              placeholder="リビングの本棚 など"
              value={draft.locationName}
              onChange={(event) => update('locationName', event.target.value)}
            />
            <datalist id="book-location-options">
              {suggestions.locations.map((name) => (
                <option key={name} value={name} />
              ))}
            </datalist>
          </Field>
          <Field label="価格コード（任意）" wide>
            <input
              id="price-code"
              className={inputClassName}
              inputMode="numeric"
              maxLength={13}
              placeholder="191か192から始まる13桁"
              value={draft.priceCode}
              onChange={(event) =>
                registration.updatePriceCode(event.target.value)
              }
              onKeyDown={(event) => {
                if (event.key === 'Enter') event.preventDefault()
              }}
            />
            {looksLikePriceCode(draft.priceCode) && (
              <span className="mt-1.5 block text-xs text-muted-foreground">
                Cコード：{draft.priceCode.slice(3, 7)} ·{' '}
                {draft.priceCode.startsWith('191')
                  ? '定価（1997年以前のため税込の場合あり）'
                  : '本体価格'}
                ：{Number(draft.priceCode.slice(7, 12)).toLocaleString('ja-JP')}
                円
              </span>
            )}
          </Field>
          <Field label="購入時の状態">
            <select
              className={inputClassName}
              value={draft.acquisitionCondition}
              onChange={(event) =>
                update(
                  'acquisitionCondition',
                  event.target
                    .value as RegistrationDraft['acquisitionCondition'],
                )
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
              value={{ kind: draft.priceKind, text: draft.purchasePrice }}
              onChange={(price) =>
                registration.setDraft((current) => ({
                  ...current,
                  purchasePrice: price.text,
                  priceKind: price.kind,
                }))
              }
            />
            {priceFromCode(draft.priceCode) && (
              <span className="mt-1.5 block text-xs text-muted-foreground">
                価格コードの価格を初期値にしています。中古の場合は実際の購入額へ変更してください。
              </span>
            )}
          </Field>
          <Field label="タグ（任意・複数可）" wide>
            <TagInput
              id="book-tags"
              suggestions={suggestions.tags}
              tags={draft.tags}
              onChange={(tags) => update('tags', tags)}
            />
          </Field>
        </div>
      </div>
      <RegistrationDetails
        draft={draft}
        shown={registration.showDetails}
        onShownChange={registration.setShowDetails}
        update={update}
      />
      <div className="mt-6 flex flex-wrap justify-end gap-2">
        <Button type="button" variant="outline" onClick={registration.cancel}>
          キャンセル
        </Button>
        <Button
          type="submit"
          disabled={
            registration.saving || !draft.isbn.trim() || !draft.title.trim()
          }
        >
          {registration.saving ? '登録中…' : '蔵書に登録'}
        </Button>
      </div>
    </form>
  )
}
