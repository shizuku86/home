import { useId, useMemo, useState } from 'react'
import { PencilLine } from 'lucide-react'

import {
  readingStatusLabels,
  readingStatuses,
} from '../../../shared/book-classification'
import type { ReadingStatus } from '../../../shared/book-classification'

import { inputClassName } from '#/components/auth-card'
import { Button } from '#/components/ui/button'
import { Dialog } from '#/components/ui/dialog'
import {
  PriceInput,
  emptyPrice,
  formatPrice,
  priceValue,
} from '#/components/price-input'
import type { PriceDraft } from '#/components/price-input'
import { bookLocations, temporaryPlaces } from '#/lib/book-list'
import type { Book } from '#/lib/library-cache'
import { useLibraryCache } from '#/lib/library-cache-provider'
import {
  booksFetch,
  libraryIsSealed,
  useSealedLibrary,
} from '#/lib/sealed-library'

/** The settings that can be changed for many books at once. */
const fields = {
  locationName: 'しまっている場所',
  temporaryLocation: '一時的な場所',
  publisher: '出版社',
  label: 'レーベル',
  seriesName: 'シリーズ',
  readingStatus: '読書状態',
  addTags: 'タグを追加',
  purchasePrice: '購入価格',
  coverApproved: '書影の判定',
  visibility: '公開',
} as const
type Field = keyof typeof fields

function names(values: (string | null | undefined)[]) {
  return [...new Set(values.filter((value): value is string => !!value))].sort(
    (a, b) => a.localeCompare(b, 'ja'),
  )
}

/** What the button does, and what the notice says once it is done. */
function describe(
  field: Field,
  text: string,
  status: ReadingStatus,
  price: PriceDraft,
  approve: boolean,
) {
  if (field === 'visibility')
    return approve
      ? { action: '公開する', done: '公開しました' }
      : { action: '非公開にする', done: '非公開にしました' }
  if (field === 'coverApproved')
    return approve
      ? { action: '良い書影にする', done: '良い書影にしました' }
      : { action: '要確認に戻す', done: '要確認に戻しました' }
  if (field === 'purchasePrice') {
    const value = priceValue(price)
    if (value == null)
      return { action: '未入力に戻す', done: '未入力に戻しました' }
    const label = formatPrice(value)
    return { action: `${label}にする`, done: `${label}にしました` }
  }
  if (field === 'readingStatus') {
    const label = readingStatusLabels[status]
    return { action: `${label}にする`, done: `${label}にしました` }
  }
  if (field === 'addTags')
    return { action: `「${text}」を追加`, done: `「${text}」を追加しました` }
  if (text)
    return { action: `「${text}」にする`, done: `「${text}」にしました` }
  if (field === 'temporaryLocation')
    return { action: '元の場所に戻す', done: '元の場所に戻しました' }
  return { action: '空にする', done: '空にしました' }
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
  books: Book[]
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

function BulkEditForm({
  books,
  selectedIds,
}: {
  books: Book[]
  selectedIds: ReadonlySet<string>
}) {
  const cache = useLibraryCache()
  const { syncShelf } = useSealedLibrary()
  const [field, setField] = useState<Field>('locationName')
  const [value, setValue] = useState('')
  const [status, setStatus] = useState<ReadingStatus>('finished')
  const [price, setPrice] = useState<PriceDraft>(emptyPrice)
  const [approve, setApprove] = useState(true)
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState<{ error?: boolean; text: string }>()
  const listId = useId()
  const count = selectedIds.size

  const suggestions = useMemo(() => {
    switch (field) {
      case 'locationName':
        return names(books.flatMap(bookLocations))
      case 'temporaryLocation':
        return names([
          ...temporaryPlaces,
          ...books.map((book) => book.temporaryLocation),
        ])
      case 'publisher':
        return names(books.map((book) => book.publisher))
      case 'label':
        return names(books.map((book) => book.label))
      case 'seriesName':
        return names(books.map((book) => book.seriesName))
      case 'addTags':
        return names(books.flatMap((book) => book.tags))
      case 'readingStatus':
      case 'purchasePrice':
      case 'coverApproved':
      case 'visibility':
        return []
    }
  }, [books, field])

  const text = value.trim()
  const { action, done } = describe(field, text, status, price, approve)
  const needsText = field === 'addTags' && !text

  async function apply() {
    if (needsText || count === 0) return
    // Emptying a field on many books is easy to do by mistake.
    const clearing =
      field === 'coverApproved' || field === 'visibility'
        ? false
        : field === 'purchasePrice'
          ? priceValue(price) === null
          : field !== 'readingStatus' &&
            field !== 'addTags' &&
            field !== 'temporaryLocation' &&
            !text
    if (
      clearing &&
      !window.confirm(
        `${count}冊の${fields[field]}を空にします。よろしいですか？`,
      )
    )
      return
    const changes =
      field === 'visibility'
        ? { visibility: approve ? 'public' : 'private' }
        : field === 'coverApproved'
          ? { coverApproved: approve }
          : field === 'purchasePrice'
            ? { purchasePrice: priceValue(price) }
            : field === 'readingStatus'
              ? { readingStatus: status }
              : field === 'addTags'
                ? { addTags: [text] }
                : { [field]: text || null }
    setSaving(true)
    setMessage(undefined)
    try {
      const response = await booksFetch(`/bulk`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ids: [...selectedIds], changes }),
      })
      if (!response.ok) throw new Error('Bulk update failed')
      const { updated } = (await response.json()) as { updated: number }
      // Hidden from followers only once the shelf is written again.
      if (field === 'visibility' && !approve)
        try {
          await syncShelf()
        } catch {
          setMessage({
            error: true,
            text: `${updated}冊を非公開にしましたが、フォロワーの本棚からまだ消せていません。通信できるようになると自動で消します。`,
          })
          void cache.refresh()
          return
        }
      setMessage({
        text:
          field === 'visibility'
            ? `${updated}冊を${done}。`
            : `${updated}冊の${fields[field]}を${done}。`,
      })
      setValue('')
      setPrice(emptyPrice)
      void cache.refresh()
    } catch {
      setMessage({ error: true, text: 'まとめて設定できませんでした。' })
    } finally {
      setSaving(false)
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
      <label className="grid gap-1 text-xs font-medium">
        変更する項目
        <select
          className={inputClassName}
          value={field}
          onChange={(event) => {
            setField(event.target.value as Field)
            setValue('')
            setPrice(emptyPrice)
            setMessage(undefined)
          }}
        >
          {Object.entries(fields)
            // Only the encrypted library has followers who see a shelf.
            .filter(([key]) => key !== 'visibility' || libraryIsSealed())
            .map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
        </select>
      </label>
      {field === 'visibility' ? (
        <label className="grid gap-1 text-xs font-medium">
          新しい公開設定
          <select
            className={inputClassName}
            value={approve ? 'public' : 'private'}
            onChange={(event) => setApprove(event.target.value === 'public')}
          >
            <option value="public">公開（フォロワーの本棚に表示）</option>
            <option value="private">非公開（自分だけ）</option>
          </select>
        </label>
      ) : field === 'coverApproved' ? (
        <label className="grid gap-1 text-xs font-medium">
          新しい判定
          <select
            className={inputClassName}
            value={approve ? 'good' : 'check'}
            onChange={(event) => setApprove(event.target.value === 'good')}
          >
            <option value="good">良い書影</option>
            <option value="check">要確認</option>
          </select>
          <span className="font-normal text-muted-foreground">
            今の書影を判定します。あとで書影を変えると、判定は要確認に戻ります。Amazonの書影は、判定によらず良い書影として扱います。
          </span>
        </label>
      ) : field === 'purchasePrice' ? (
        <div className="grid gap-1 text-xs font-medium">
          <span aria-hidden="true">新しい購入価格</span>
          <PriceInput
            label="新しい購入価格"
            value={price}
            onChange={setPrice}
          />
          <span className="font-normal text-muted-foreground">
            選んだ本の所持情報すべてに設定します。「金額」で空欄なら未入力に戻します。
          </span>
        </div>
      ) : field === 'readingStatus' ? (
        <label className="grid gap-1 text-xs font-medium">
          新しい読書状態
          <select
            className={inputClassName}
            value={status}
            onChange={(event) => setStatus(event.target.value as ReadingStatus)}
          >
            {readingStatuses.map((option) => (
              <option key={option} value={option}>
                {readingStatusLabels[option]}
              </option>
            ))}
          </select>
        </label>
      ) : (
        <label className="grid gap-1 text-xs font-medium">
          {field === 'addTags' ? '追加するタグ' : `新しい${fields[field]}`}
          <input
            className={inputClassName}
            list={listId}
            placeholder={
              field === 'addTags'
                ? 'タグ名'
                : field === 'temporaryLocation'
                  ? '空なら元の場所に戻す'
                  : '空なら空にする'
            }
            value={value}
            onChange={(event) => setValue(event.target.value)}
          />
          <datalist id={listId}>
            {suggestions.map((name) => (
              <option key={name} value={name} />
            ))}
          </datalist>
        </label>
      )}
      {message && (
        <p
          className={`text-sm ${message.error ? 'text-destructive' : 'text-muted-foreground'}`}
          role={message.error ? 'alert' : 'status'}
        >
          {message.text}
        </p>
      )}
      <div className="flex justify-end">
        <Button disabled={saving || count === 0 || needsText} type="submit">
          {saving ? '設定中…' : `${count}冊を${action}`}
        </Button>
      </div>
    </form>
  )
}
