import { AuthorInput } from '#/components/author-input'
import { inputClassName } from '#/components/auth-card'
import {
  GenrePicker,
  ReadingStatusPicker,
} from '#/components/book-classification-inputs'
import { Field } from '#/components/form-field'
import { PriceInput } from '#/components/price-input'
import { TagInput } from '#/components/tag-input'
import { Button } from '#/components/ui/button'
import { normalizeAmazonProductUrl } from '../../../../shared/amazon-product-url'
import { sharedPrice } from './draft'
import type { Book, BookDraft, BookSuggestions } from './types'

/** The editor of a book's bibliographic data. */
export function BookEditForm({
  book,
  draft,
  suggestions,
  saving,
  onChange,
  onSubmit,
  onCancel,
}: {
  book: Book
  draft: BookDraft
  suggestions: BookSuggestions
  saving: boolean
  onChange: (draft: BookDraft) => void
  onSubmit: () => void
  onCancel: () => void
}) {
  function update<TKey extends keyof BookDraft>(
    key: TKey,
    value: BookDraft[TKey],
  ) {
    onChange({ ...draft, [key]: value })
  }

  return (
    <form
      className="mt-6 rounded-2xl border p-4 sm:p-6"
      onSubmit={(event) => {
        event.preventDefault()
        onSubmit()
      }}
    >
      <h1 className="text-2xl font-semibold">書誌情報を編集</h1>
      <div className="mt-6 grid gap-4 sm:grid-cols-2">
        {/* A magazine has its 雑誌コード, never an ISBN or price code. */}
        {!book.magazine && (
          <>
            <Field label="ISBN">
              <input
                className={inputClassName}
                inputMode="numeric"
                value={draft.isbn}
                onChange={(event) => update('isbn', event.target.value)}
              />
            </Field>
            <Field label="価格コード">
              <input
                className={inputClassName}
                inputMode="numeric"
                maxLength={13}
                value={draft.priceCode}
                onChange={(event) => update('priceCode', event.target.value)}
              />
            </Field>
          </>
        )}
        <Field as="div" label="購入価格">
          <PriceInput
            label="購入価格"
            value={draft.price}
            onChange={(price) =>
              onChange({ ...draft, price, priceTouched: true })
            }
          />
          {book.copies.length > 1 && (
            <span className="mt-1.5 block text-xs text-muted-foreground">
              {book.copies.length}件の所持情報すべてに設定します。
              {sharedPrice(book) === undefined &&
                '今は所持情報ごとに価格が違うため空欄です。触らなければそのまま残り、入力して空にすると未入力に戻します。'}
            </span>
          )}
        </Field>
        <Field label="タイトル" required>
          <input
            className={inputClassName}
            required
            value={draft.title}
            onChange={(event) => update('title', event.target.value)}
          />
        </Field>
        <Field label="サブタイトル" wide>
          <input
            className={inputClassName}
            value={draft.subtitle}
            onChange={(event) => update('subtitle', event.target.value)}
          />
        </Field>
        <Field label={book.magazine ? '誌名' : 'シリーズ（任意）'}>
          <input
            className={inputClassName}
            list="edit-book-series-options"
            value={draft.seriesName}
            onChange={(event) => update('seriesName', event.target.value)}
          />
          <datalist id="edit-book-series-options">
            {suggestions.series.map((name) => (
              <option key={name} value={name} />
            ))}
          </datalist>
        </Field>
        <Field label={book.magazine ? '号' : '巻数・巻名（任意）'}>
          <input
            className={inputClassName}
            placeholder={book.magazine ? '2026年1月号 など' : '1、上、下 など'}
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
        <Field label="言語">
          <select
            className={inputClassName}
            value={draft.language}
            onChange={(event) =>
              update('language', event.target.value as BookDraft['language'])
            }
          >
            <option value="ja">日本語</option>
            <option value="ko">韓国語</option>
            <option value="en">英語</option>
            <option value="other">その他</option>
          </select>
        </Field>
        <Field as="div" label="読書状態" wide>
          <ReadingStatusPicker
            value={draft.readingStatus}
            onChange={(status) => update('readingStatus', status)}
          />
        </Field>
        <Field as="div" label="ジャンル（複数可）" wide>
          <GenrePicker
            value={draft.genres}
            onChange={(genres) => update('genres', genres)}
          />
        </Field>
        <Field label="しまっている場所（任意）">
          <input
            className={inputClassName}
            list="edit-book-location-options"
            placeholder="リビングの本棚 など"
            value={draft.locationName}
            onChange={(event) => update('locationName', event.target.value)}
          />
          <datalist id="edit-book-location-options">
            {suggestions.locations.map((name) => (
              <option key={name} value={name} />
            ))}
          </datalist>
        </Field>
        <Field label="タグ（任意・複数可）" wide>
          <TagInput
            id="edit-book-tags"
            suggestions={suggestions.tags}
            tags={draft.tags}
            onChange={(tags) => update('tags', tags)}
          />
        </Field>
        <Field as="div" label="著者" wide>
          <AuthorInput
            id="edit-book-authors"
            authors={draft.authors}
            suggestions={suggestions.authors}
            onChange={(authors) => update('authors', authors)}
          />
        </Field>
        <Field label="出版社">
          <input
            className={inputClassName}
            value={draft.publisher}
            onChange={(event) => update('publisher', event.target.value)}
          />
        </Field>
        <Field label="出版日">
          <input
            className={inputClassName}
            value={draft.publishedDate}
            onChange={(event) => update('publishedDate', event.target.value)}
          />
        </Field>
        <Field label="表紙画像URL" wide>
          <input
            className={inputClassName}
            type="url"
            value={draft.coverImageUrl}
            onChange={(event) => update('coverImageUrl', event.target.value)}
          />
        </Field>
        <Field label="Amazon検索URL" wide>
          <input
            className={inputClassName}
            type="url"
            value={draft.amazonUrl}
            onChange={(event) => update('amazonUrl', event.target.value)}
          />
        </Field>
        <Field label="Amazon販売ページURL（任意）" wide>
          <input
            className={inputClassName}
            type="url"
            placeholder="https://www.amazon.co.jp/dp/..."
            value={draft.amazonProductUrl}
            onBlur={(event) =>
              update(
                'amazonProductUrl',
                normalizeAmazonProductUrl(event.target.value),
              )
            }
            onChange={(event) => update('amazonProductUrl', event.target.value)}
          />
        </Field>
        <Field label="あらすじ" wide>
          <textarea
            className={`${inputClassName} min-h-32 py-2`}
            value={draft.description}
            onChange={(event) => update('description', event.target.value)}
          />
        </Field>
      </div>
      <div className="mt-6 flex justify-end gap-2">
        <Button type="button" variant="outline" onClick={onCancel}>
          キャンセル
        </Button>
        <Button type="submit" disabled={saving || !draft.title.trim()}>
          {saving ? '保存中…' : '変更を保存'}
        </Button>
      </div>
    </form>
  )
}
