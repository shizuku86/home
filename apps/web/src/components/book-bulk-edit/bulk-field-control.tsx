import {
  bookGenreLabels,
  bookGenres,
  readingStatusLabels,
  readingStatuses,
} from '../../../../shared/book-classification'
import type { ReadingStatus } from '../../../../shared/book-classification'
import { inputClassName } from '#/components/auth-card'
import { AuthorInput } from '#/components/author-input'
import { PriceInput } from '#/components/price-input'
import type { Draft } from './bulk-draft'
import { fields } from './bulk-fields'
import type { Field, TextField } from './bulk-fields'
import { LanguageSelect } from '#/components/book-fields/language-select'
import { SuggestedInput } from '#/components/book-fields/suggested-input'

/** The input of one chosen setting: what it is to become. */
export function BulkFieldControl({
  field,
  draft,
  suggestions,
  onChange,
}: {
  field: Field
  draft: Draft
  suggestions: Record<TextField | 'authors', string[]>
  onChange: (draft: Draft) => void
}) {
  switch (field) {
    case 'readingStatus':
      return (
        <select
          aria-label="新しい読書状態"
          className={inputClassName}
          value={draft.status}
          onChange={(event) =>
            onChange({
              ...draft,
              status: event.target.value as ReadingStatus,
            })
          }
        >
          {readingStatuses.map((option) => (
            <option key={option} value={option}>
              {readingStatusLabels[option]}
            </option>
          ))}
        </select>
      )
    case 'visibility':
      return (
        <select
          aria-label="新しい公開設定"
          className={inputClassName}
          value={draft.visible ? 'public' : 'private'}
          onChange={(event) =>
            onChange({ ...draft, visible: event.target.value === 'public' })
          }
        >
          <option value="public">公開（フォロワーの本棚に表示）</option>
          <option value="private">非公開（自分だけ）</option>
        </select>
      )
    case 'coverApproved':
      return (
        <>
          <select
            aria-label="新しい書影の判定"
            className={inputClassName}
            value={draft.approve ? 'good' : 'check'}
            onChange={(event) =>
              onChange({ ...draft, approve: event.target.value === 'good' })
            }
          >
            <option value="good">良い書影</option>
            <option value="check">要確認</option>
          </select>
          <span className="mt-1 block text-xs text-muted-foreground">
            今の書影を判定します。あとで書影を変えると、判定は要確認に戻ります。Amazonの書影は、判定によらず良い書影として扱います。
          </span>
        </>
      )
    case 'purchasePrice':
      return (
        <>
          <PriceInput
            label="新しい購入価格"
            value={draft.price}
            onChange={(price) => onChange({ ...draft, price })}
          />
          <span className="mt-1 block text-xs text-muted-foreground">
            選んだ本の所持情報すべてに設定します。「金額」で空欄なら未入力に戻します。
          </span>
        </>
      )
    case 'genres':
      return (
        <div
          aria-label="新しいジャンル"
          className="flex flex-wrap gap-x-4 gap-y-2"
          role="group"
        >
          {bookGenres.map((genre) => (
            <label
              className="inline-flex min-h-8 items-center gap-2 text-sm"
              key={genre}
            >
              <input
                checked={draft.genres.includes(genre)}
                className="size-4"
                type="checkbox"
                onChange={(event) =>
                  onChange({
                    ...draft,
                    genres: event.target.checked
                      ? [...draft.genres, genre]
                      : draft.genres.filter((item) => item !== genre),
                  })
                }
              />
              {bookGenreLabels[genre]}
            </label>
          ))}
        </div>
      )
    case 'authors':
      return (
        <>
          <AuthorInput
            id="bulk-authors"
            authors={draft.authors}
            suggestions={suggestions.authors}
            onChange={(authors) => onChange({ ...draft, authors })}
          />
          <span className="mt-1 block text-xs text-muted-foreground">
            選んだ本の著者を、ここに並べた著者に置き換えます。
          </span>
        </>
      )
    case 'language':
      return (
        <LanguageSelect
          aria-label="新しい言語"
          value={draft.language}
          onChange={(language) => onChange({ ...draft, language })}
        />
      )
    default: {
      const textField = field
      const tags = textField === 'addTags' || textField === 'removeTags'
      return (
        <>
          <SuggestedInput
            suggestions={suggestions[textField]}
            aria-label={
              tags
                ? textField === 'addTags'
                  ? '追加するタグ'
                  : '外すタグ'
                : `新しい${fields[field]}`
            }
            placeholder={
              tags
                ? 'タグ名（「、」で区切ると複数）'
                : field === 'temporaryLocation'
                  ? '空なら元の場所に戻す'
                  : '空なら空にする'
            }
            value={draft.text[textField]}
            onChange={(event) =>
              onChange({
                ...draft,
                text: { ...draft.text, [textField]: event.target.value },
              })
            }
          />
        </>
      )
    }
  }
}
