import { useId, useMemo, useState } from 'react'
import { PencilLine } from 'lucide-react'

import {
  bookGenreLabels,
  bookGenres,
  readingStatusLabels,
  readingStatuses,
} from '../../../shared/book-classification'
import type {
  BookGenre,
  ReadingStatus,
} from '../../../shared/book-classification'

import { inputClassName } from '#/components/auth-card'
import { Button } from '#/components/ui/button'
import { Dialog } from '#/components/ui/dialog'
import { ConfirmDialog } from '#/components/confirm-dialog'
import {
  PriceInput,
  emptyPrice,
  formatPrice,
  priceValue,
} from '#/components/price-input'
import type { PriceDraft } from '#/components/price-input'
import { bookLocations } from '#/lib/book-list/book-places'
import { temporaryPlaces } from '#/lib/book-list/options'
import type { ListedBook } from '#/lib/library-cache'
import { useLibraryCache } from '#/lib/library-cache-provider'
import { ShownToError, narrowFirst } from '#/lib/shown-to'
import { booksFetch } from '#/lib/library-route'
import { useSealedLibrary } from '#/lib/sealed-library'

/**
 * The settings that can be changed for many books at once, in the order
 * shown. Several can be changed together.
 */
const fields = {
  readingStatus: '読書状態',
  visibility: '公開',
  locationName: 'しまっている場所',
  temporaryLocation: '一時的な場所',
  seriesName: 'シリーズ',
  publisher: '出版社',
  label: 'レーベル',
  genres: 'ジャンル',
  language: '言語',
  addTags: 'タグを追加',
  removeTags: 'タグを外す',
  purchasePrice: '購入価格',
  coverApproved: '書影の判定',
} as const
type Field = keyof typeof fields
type TextField =
  | 'locationName'
  | 'temporaryLocation'
  | 'seriesName'
  | 'publisher'
  | 'label'
  | 'addTags'
  | 'removeTags'
const textFields = new Set<Field>([
  'locationName',
  'temporaryLocation',
  'seriesName',
  'publisher',
  'label',
  'addTags',
  'removeTags',
])
const languages = { ja: '日本語', ko: '韓国語', en: '英語', other: 'その他' }
type Language = keyof typeof languages

function names(values: (string | null | undefined)[]) {
  return [...new Set(values.filter((value): value is string => !!value))].sort(
    (a, b) => a.localeCompare(b, 'ja'),
  )
}

/** `漫画, 少年` or `漫画、少年`: several tags at once. */
function tagList(text: string) {
  return [
    ...new Set(
      text
        .split(/[,、，]/)
        .map((tag) => tag.trim())
        .filter(Boolean),
    ),
  ]
}

/**
 * Shown at the bottom of the screen while any book is chosen: how many, and
 * the way to change them. Choosing and unchoosing happen on the books.
 */
export function BookBulkEditBar({
  count,
  onEdit,
}: {
  count: number
  onEdit: () => void
}) {
  return (
    <div
      aria-label="選択した本"
      className="fixed inset-x-0 bottom-0 z-40 border-t bg-background/95 pb-[env(safe-area-inset-bottom)] shadow-[0_-4px_16px_rgb(0_0_0/0.08)] backdrop-blur lg:left-[240px]"
      data-testid="bulk-bar"
      role="region"
    >
      <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-2 px-4 py-3">
        <p
          className="text-sm font-medium tabular-nums"
          data-testid="selected-count"
        >
          {count}冊を選択中
        </p>
        <Button aria-haspopup="dialog" onClick={onEdit}>
          <PencilLine /> まとめて設定
        </Button>
      </div>
    </div>
  )
}

/**
 * One setting at a time, applied to every chosen book. The window stays
 * open afterwards, so another setting can follow for the same books.
 */
export function BookBulkEditDialog({
  books,
  open,
  selectedIds,
  onClose,
}: {
  books: ListedBook[]
  open: boolean
  selectedIds: ReadonlySet<string>
  onClose: () => void
}) {
  return (
    <Dialog
      description={`選択中の${selectedIds.size}冊に、同じ設定をまとめて適用します。`}
      open={open}
      title="まとめて設定"
      onClose={onClose}
    >
      <BulkEditForm books={books} selectedIds={selectedIds} />
    </Dialog>
  )
}

interface Draft {
  text: Record<TextField, string>
  status: ReadingStatus
  price: PriceDraft
  approve: boolean
  visible: boolean
  genres: BookGenre[]
  language: Language
}

const emptyDraft: Draft = {
  text: {
    locationName: '',
    temporaryLocation: '',
    seriesName: '',
    publisher: '',
    label: '',
    addTags: '',
    removeTags: '',
  },
  status: 'finished',
  price: emptyPrice,
  approve: true,
  visible: true,
  genres: [],
  language: 'ja',
}

/** What one field becomes, in words: `読書状態：読了`. */
function summary(field: Field, draft: Draft) {
  const text = textFields.has(field)
    ? draft.text[field as TextField].trim()
    : ''
  switch (field) {
    case 'readingStatus':
      return readingStatusLabels[draft.status]
    case 'visibility':
      return draft.visible ? '公開' : '非公開'
    case 'coverApproved':
      return draft.approve ? '良い書影' : '要確認'
    case 'purchasePrice': {
      const value = priceValue(draft.price)
      return value == null ? '未入力' : formatPrice(value)
    }
    case 'genres':
      return (
        draft.genres.map((genre) => bookGenreLabels[genre]).join('・') || 'なし'
      )
    case 'language':
      return languages[draft.language]
    case 'addTags':
      return `${tagList(text)
        .map((tag) => `「${tag}」`)
        .join('')}を追加`
    case 'removeTags':
      return `${tagList(text)
        .map((tag) => `「${tag}」`)
        .join('')}を外す`
    case 'temporaryLocation':
      return text ? `「${text}」` : '元の場所に戻す'
    default:
      return text ? `「${text}」` : '空'
  }
}

/** The request's `changes` for the chosen fields. */
function changesOf(chosen: Field[], draft: Draft) {
  const changes: Record<string, unknown> = {}
  for (const field of chosen) {
    switch (field) {
      case 'readingStatus':
        changes.readingStatus = draft.status
        break
      case 'visibility':
        changes.visibility = draft.visible ? 'public' : 'private'
        break
      case 'coverApproved':
        changes.coverApproved = draft.approve
        break
      case 'purchasePrice':
        changes.purchasePrice = priceValue(draft.price)
        break
      case 'genres':
        changes.genres = draft.genres
        break
      case 'language':
        changes.language = draft.language
        break
      case 'addTags':
      case 'removeTags':
        changes[field] = tagList(draft.text[field])
        break
      default:
        changes[field] = draft.text[field].trim() || null
    }
  }
  return changes
}

function BulkEditForm({
  books,
  selectedIds,
}: {
  books: ListedBook[]
  selectedIds: ReadonlySet<string>
}) {
  const cache = useLibraryCache()
  const { syncShelf } = useSealedLibrary()
  const available = Object.keys(fields) as Field[]
  const [chosen, setChosen] = useState<ReadonlySet<Field>>(new Set())
  const [draft, setDraft] = useState<Draft>(emptyDraft)
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState<{ error?: boolean; text: string }>()
  /** The fields that would be emptied, asked about before applying. */
  const [emptying, setEmptying] = useState<Field[]>([])
  const listId = useId()
  const count = selectedIds.size
  const picked = available.filter((field) => chosen.has(field))

  const suggestions = useMemo(
    () => ({
      locationName: names(books.flatMap(bookLocations)),
      temporaryLocation: names([
        ...temporaryPlaces,
        ...books.map((book) => book.temporaryLocation),
      ]),
      publisher: names(books.map((book) => book.publisher)),
      label: names(books.map((book) => book.label)),
      seriesName: names(books.map((book) => book.seriesName)),
      addTags: names(books.flatMap((book) => book.tags)),
      // Only the tags the chosen books have.
      removeTags: names(
        books
          .filter((book) => selectedIds.has(book.id))
          .flatMap((book) => book.tags),
      ),
    }),
    [books, selectedIds],
  )

  const missingTags = picked.some(
    (field) =>
      (field === 'addTags' || field === 'removeTags') &&
      tagList(draft.text[field]).length === 0,
  )

  const toggle = (field: Field, on: boolean) => {
    setMessage(undefined)
    setChosen((current) => {
      const next = new Set(current)
      if (on) next.add(field)
      else next.delete(field)
      return next
    })
  }
  const setText = (field: TextField, value: string) =>
    setDraft((current) => ({
      ...current,
      text: { ...current.text, [field]: value },
    }))

  async function apply() {
    if (!picked.length || missingTags || count === 0) return
    // Emptying a field on many books is easy to do by mistake.
    const emptied = picked.filter((field) =>
      field === 'purchasePrice'
        ? priceValue(draft.price) === null
        : field === 'genres'
          ? draft.genres.length === 0
          : textFields.has(field) &&
            field !== 'temporaryLocation' &&
            field !== 'addTags' &&
            field !== 'removeTags' &&
            !draft.text[field as TextField].trim(),
    )
    if (emptied.length) {
      setEmptying(emptied)
      return
    }
    await commit()
  }

  async function commit() {
    setSaving(true)
    setMessage(undefined)
    const ids = new Set(selectedIds)
    const save = async () => {
      const response = await booksFetch(`/bulk`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ids: [...ids],
          changes: changesOf(picked, draft),
        }),
      })
      if (!response.ok) throw new Error('Bulk update failed')
      return ((await response.json()) as { updated: number }).updated
    }
    try {
      // Made private: taken off every shelf (the public copies too) first,
      // and saved only then.
      const updated =
        chosen.has('visibility') && !draft.visible
          ? await narrowFirst({
              books: (all) =>
                all.map((b) =>
                  ids.has(b.id) ? { ...b, visibility: 'private' as const } : b,
                ),
              sync: syncShelf,
              save,
            })
          : await save()
      const done = `${updated}冊を更新しました（${picked
        .map((field) => `${fields[field]}：${summary(field, draft)}`)
        .join('、')}）。`
      setMessage({ text: done })
      // Nothing stays chosen, so a second press changes nothing by mistake.
      setChosen(new Set())
      setDraft(emptyDraft)
      void cache.refresh()
    } catch (cause) {
      setMessage({
        error: true,
        text:
          cause instanceof ShownToError && cause.step === 'shelf'
            ? 'フォロワーの本棚から外せなかったので、変更していません。通信を確かめて、もう一度お試しください。'
            : 'まとめて設定できませんでした。',
      })
    } finally {
      setSaving(false)
    }
  }

  function control(field: Field) {
    switch (field) {
      case 'readingStatus':
        return (
          <select
            aria-label="新しい読書状態"
            className={inputClassName}
            value={draft.status}
            onChange={(event) =>
              setDraft({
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
              setDraft({ ...draft, visible: event.target.value === 'public' })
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
                setDraft({ ...draft, approve: event.target.value === 'good' })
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
              onChange={(price) => setDraft({ ...draft, price })}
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
                    setDraft({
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
      case 'language':
        return (
          <select
            aria-label="新しい言語"
            className={inputClassName}
            value={draft.language}
            onChange={(event) =>
              setDraft({ ...draft, language: event.target.value as Language })
            }
          >
            {Object.entries(languages).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        )
      default: {
        const textField = field
        const tags = textField === 'addTags' || textField === 'removeTags'
        return (
          <>
            <input
              aria-label={
                tags
                  ? textField === 'addTags'
                    ? '追加するタグ'
                    : '外すタグ'
                  : `新しい${fields[field]}`
              }
              className={inputClassName}
              list={`${listId}-${field}`}
              placeholder={
                tags
                  ? 'タグ名（「、」で区切ると複数）'
                  : field === 'temporaryLocation'
                    ? '空なら元の場所に戻す'
                    : '空なら空にする'
              }
              value={draft.text[textField]}
              onChange={(event) => setText(textField, event.target.value)}
            />
            <datalist id={`${listId}-${field}`}>
              {suggestions[textField].map((name) => (
                <option key={name} value={name} />
              ))}
            </datalist>
          </>
        )
      }
    }
  }

  return (
    <form
      className="grid gap-4"
      onSubmit={(event) => {
        event.preventDefault()
        void apply()
      }}
    >
      <p className="text-sm text-muted-foreground">
        変える項目にチェックを入れてください。チェックした項目を、まとめて一度に変えます。
      </p>
      <div className="grid gap-2">
        {available.map((field) => (
          <fieldset
            className="rounded-lg border px-3 py-2"
            data-testid={`bulk-field-${field}`}
            key={field}
          >
            <label className="flex min-h-9 items-center gap-2 text-sm font-medium">
              <input
                checked={chosen.has(field)}
                className="size-4"
                type="checkbox"
                onChange={(event) => toggle(field, event.target.checked)}
              />
              {fields[field]}
            </label>
            {chosen.has(field) && (
              <div className="mt-1 pb-1">{control(field)}</div>
            )}
          </fieldset>
        ))}
      </div>
      {message && (
        <p
          className={`text-sm ${message.error ? 'text-destructive' : 'text-muted-foreground'}`}
          role={message.error ? 'alert' : 'status'}
        >
          {message.text}
        </p>
      )}
      <div className="flex justify-end">
        <Button
          disabled={saving || count === 0 || !picked.length || missingTags}
          type="submit"
        >
          {saving
            ? '設定中…'
            : picked.length
              ? `${count}冊に${picked.length}項目を適用`
              : '項目を選んでください'}
        </Button>
      </div>
      <ConfirmDialog
        open={emptying.length > 0}
        title="空にしますか？"
        confirmLabel="空にして適用"
        onConfirm={() => {
          setEmptying([])
          void commit()
        }}
        onClose={() => setEmptying([])}
      >
        <p>
          {count}冊の{emptying.map((field) => fields[field]).join('・')}
          を空にします。
        </p>
      </ConfirmDialog>
    </form>
  )
}
