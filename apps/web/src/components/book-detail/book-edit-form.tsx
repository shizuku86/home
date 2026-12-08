import { AuthorInput } from '#/components/author-input'
import { inputClassName } from '#/components/auth-card'
import { AmazonProductUrlInput } from '#/components/book-fields/amazon-product-url-input'
import { GenresField } from '#/components/book-fields/genres-field'
import { LabelFields } from '#/components/book-fields/label-fields'
import { LanguageSelect } from '#/components/book-fields/language-select'
import { LocationField } from '#/components/book-fields/location-field'
import { ReadingStatusField } from '#/components/book-fields/reading-status-field'
import { SeriesFields } from '#/components/book-fields/series-fields'
import { TagsField } from '#/components/book-fields/tags-field'
import { Field } from '#/components/form-field'
import { PriceInput } from '#/components/price-input'
import { Button } from '#/components/ui/button'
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
        <SeriesFields
          magazine={!!book.magazine}
          seriesName={draft.seriesName}
          volumeNumber={draft.volumeNumber}
          suggestions={suggestions.series}
          onSeriesChange={(name) => update('seriesName', name)}
          onVolumeChange={(volume) => update('volumeNumber', volume)}
        />
        <LabelFields
          label={draft.label}
          labelNumber={draft.labelNumber}
          onChange={(change) => onChange({ ...draft, ...change })}
        />
        <Field label="言語">
          <LanguageSelect
            value={draft.language}
            onChange={(language) => update('language', language)}
          />
        </Field>
        <ReadingStatusField
          value={draft.readingStatus}
          onChange={(status) => update('readingStatus', status)}
        />
        <GenresField
          value={draft.genres}
          onChange={(genres) => update('genres', genres)}
        />
        <LocationField
          value={draft.locationName}
          suggestions={suggestions.locations}
          onChange={(name) => update('locationName', name)}
        />
        <TagsField
          value={draft.tags}
          suggestions={suggestions.tags}
          onChange={(tags) => update('tags', tags)}
        />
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
          <AmazonProductUrlInput
            value={draft.amazonProductUrl}
            onChange={(url) => update('amazonProductUrl', url)}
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
