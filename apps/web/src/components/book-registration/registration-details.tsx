import { ExternalLink } from 'lucide-react'
import { inputClassName } from '#/components/auth-card'
import { Field } from '#/components/form-field'
import { SegmentedControl } from '#/components/ui/segmented-control'
import { normalizeAmazonProductUrl } from '../../../../shared/amazon-product-url'
import { amazonSearchUrl } from '../../../../shared/book-metadata'
import type { RegistrationDraft } from './registration-draft'

/** The fields a lookup usually fills: shown when one is missing, or asked. */
export function RegistrationDetails({
  draft,
  shown,
  onShownChange,
  update,
}: {
  draft: RegistrationDraft
  shown: boolean
  onShownChange: (shown: boolean) => void
  update: <TKey extends keyof RegistrationDraft>(
    key: TKey,
    value: RegistrationDraft[TKey],
  ) => void
}) {
  return (
    <section aria-label="詳細" className="mt-6 rounded-xl border p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-medium">
          詳細（サブタイトル・出版社・表紙・Amazonなど）
        </h3>
        <SegmentedControl
          label="入力欄"
          options={[
            { value: 'hidden', label: '隠す' },
            { value: 'shown', label: '表示する' },
          ]}
          value={shown ? 'shown' : 'hidden'}
          onChange={(value) => onShownChange(value === 'shown')}
        />
      </div>
      <div className={shown ? 'mt-4 grid gap-4 sm:grid-cols-2' : 'hidden'}>
        <Field label="ISBN" required wide>
          <input
            className={inputClassName}
            inputMode="numeric"
            required
            value={draft.isbn}
            onChange={(event) => update('isbn', event.target.value)}
          />
        </Field>
        <Field label="サブタイトル" wide>
          <input
            className={inputClassName}
            value={draft.subtitle}
            onChange={(event) => update('subtitle', event.target.value)}
          />
        </Field>
        <Field label="言語">
          <select
            className={inputClassName}
            value={draft.language}
            onChange={(event) =>
              update(
                'language',
                event.target.value as RegistrationDraft['language'],
              )
            }
          >
            <option value="ja">日本語</option>
            <option value="ko">韓国語</option>
            <option value="en">英語</option>
            <option value="other">その他</option>
          </select>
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
            placeholder="2003-06"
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
          <span className="mt-1.5 block text-xs text-muted-foreground">
            ISBNから販売ページURLを自動で入れています。違う場合は
            <a
              className="mx-1 inline-flex items-center gap-1 font-medium underline underline-offset-4"
              href={
                draft.amazonUrl ||
                amazonSearchUrl(draft.isbn.replace(/[-\s]/g, ''))
              }
              target="_blank"
              rel="noreferrer"
            >
              Amazonで検索 <ExternalLink className="size-3" />
            </a>
            して貼り替えてください。
          </span>
        </Field>
        <Field label="あらすじ" wide>
          <textarea
            className={`${inputClassName} min-h-24 py-2`}
            value={draft.description}
            onChange={(event) => update('description', event.target.value)}
          />
        </Field>
      </div>
    </section>
  )
}
