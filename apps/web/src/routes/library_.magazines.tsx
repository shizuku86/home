import { createFileRoute, Link } from '@tanstack/react-router'
import {
  useCallback,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react'
import { Camera, Newspaper, Plus, Search } from 'lucide-react'

import {
  bookGenres,
  readingStatuses,
} from '../../../shared/book-classification'
import {
  parseMagazineCode,
  printedMagazineCode,
} from '../../../shared/magazine-code'

import { inputClassName } from '#/components/auth-card'
import { BackLink } from '#/components/back-link'
import { ReadingStatusPicker } from '#/components/book-classification-inputs'
import { BookList } from '#/components/book-list/book-list'
import { Field } from '#/components/form-field'
import { LibraryGate } from '#/components/library-gate'
import { LibraryKindNav } from '#/components/library-kind-nav'
import { Loading, PageLoading } from '#/components/loading'
import { MagazineScanner } from '#/components/magazine-scanner'
import { PriceInput } from '#/components/price-input'
import { Button } from '#/components/ui/button'
import { authClient } from '#/lib/auth-client'
import { parseBookListView } from '#/lib/book-list'
import type { BookListView } from '#/lib/book-list'
import { useLibraryCache } from '#/lib/library-cache-provider'
import {
  blankIssue,
  earlierIssue,
  issueRequest,
  numbersOf,
  withLabel,
  withListPrice,
} from '#/lib/magazine-draft'
import type { IssueDraft } from '#/lib/magazine-draft'
import { sameIssue } from '#/lib/sealed-books'
import { booksFetch, useSealedLibrary } from '#/lib/sealed-library'
import { useSessionSettled } from '#/lib/session-check'

// Magazines (雑誌): issues registered one by one, listed by magazine. They
// have no ISBN, and nothing is asked of anyone: the barcode gives the
// 雑誌コード, the issue and the price; the magazine's name comes from the
// user, and from the issues of it registered before.

export const Route = createFileRoute('/library_/magazines')({
  component: GatedMagazines,
  validateSearch: (search: Record<string, unknown>): BookListView =>
    parseBookListView(search, {
      statuses: readingStatuses,
      genres: bookGenres,
    }),
})

function messageOf(status: number) {
  if (status === 409) return 'この号はすでに登録されています。'
  if (status === 400) return '入力内容を確認してください。'
  return '登録に失敗しました。もう一度お試しください。'
}

function GatedMagazines() {
  return (
    <LibraryGate>
      <Magazines />
    </LibraryGate>
  )
}

function Magazines() {
  const session = authClient.useSession()
  const settled = useSessionSettled(session)
  const { mode } = useSealedLibrary()
  const cache = useLibraryCache()
  const view = Route.useSearch()
  const navigate = Route.useNavigate()
  const list = useSyncExternalStore(
    cache.subscribe,
    cache.getSnapshot,
    cache.getSnapshot,
  )
  const magazines = useMemo(
    () => (list.data ?? []).filter((book) => book.magazine),
    [list.data],
  )
  const locationNames = useMemo(
    () =>
      [
        ...new Set(
          (list.data ?? []).flatMap((book) =>
            book.copies.map((c) => c.locationName).filter(Boolean),
          ),
        ),
      ] as string[],
    [list.data],
  )
  const names = useMemo(
    () =>
      [
        ...new Set(magazines.map((m) => m.seriesName).filter(Boolean)),
      ] as string[],
    [magazines],
  )
  const scanRef = useRef<HTMLInputElement>(null)
  const [scanValue, setScanValue] = useState('')
  const [draft, setDraft] = useState<IssueDraft>()
  const [error, setError] = useState<string>()
  const [notice, setNotice] = useState<string>()
  const [saving, setSaving] = useState(false)
  const [showScanner, setShowScanner] = useState(false)

  const update = (change: Partial<IssueDraft>) =>
    setDraft((current) => current && withLabel({ ...current, ...change }))

  const openIssue = useCallback(
    (value: string, addOn: string | null = null) => {
      setError(undefined)
      setNotice(undefined)
      const read = parseMagazineCode(value, addOn)
      if (!read) {
        setError(
          /^(97[89]|19[12])/.test(value)
            ? '本のバーコードです。本は「本」のページで登録してください。'
            : '雑誌のバーコード（491から始まる13桁）として読み取れませんでした。',
        )
        return
      }
      if (magazines.some((m) => m.magazine && sameIssue(m.magazine, read))) {
        setError(
          `この号（${printedMagazineCode(read)}）はすでに登録されています。`,
        )
        return
      }
      const earlier = earlierIssue(magazines, read.code)
      const next: IssueDraft = {
        ...blankIssue(),
        jan: read.jan,
        code: read.code,
        year: String(read.year),
        issue: String(read.issue),
        week: read.week,
        extra: read.extra,
        name: earlier?.seriesName ?? '',
        publisher: earlier?.publisher ?? '',
        locationName: earlier?.locationName ?? '',
        fromEarlier: !!earlier?.seriesName,
      }
      setDraft(withLabel(withListPrice(next, read.priceExTax)))
    },
    [magazines],
  )

  function submitScan(value: string) {
    const code = value.replace(/\D/g, '')
    setScanValue('')
    if (!code) return
    // The add-on alone, as some readers send it after the main code.
    if (code.length === 5 && draft) {
      if (/^0\d{4}$/.test(code) && code !== '00000') {
        setDraft((current) => current && withListPrice(current, Number(code)))
        setNotice('価格を読み取りました。')
      }
      return
    }
    openIssue(code)
  }

  async function save(event: React.FormEvent) {
    event.preventDefault()
    if (!draft) return
    const numbers = numbersOf(draft)
    if (!numbers || !/^\d{5}$/.test(draft.code)) {
      setError('雑誌コード（5桁）と年・月を確認してください。')
      return
    }
    setSaving(true)
    setError(undefined)
    setNotice(undefined)
    try {
      const response = await booksFetch('', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(issueRequest(draft, numbers)),
      })
      if (!response.ok) throw new Error(messageOf(response.status))
      setDraft(undefined)
      setNotice(`${draft.name.trim()} ${draft.label.trim()}を登録しました。`)
      requestAnimationFrame(() => scanRef.current?.focus())
      await cache.refresh()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : messageOf(0))
    } finally {
      setSaving(false)
    }
  }

  if (!settled && !list.data) return <PageLoading label="確認中…" />
  if (settled && !session.data)
    return (
      <main className="mx-auto max-w-xl px-6 py-16">
        <h1 className="text-2xl font-semibold">ログインが必要です</h1>
        <Button className="mt-6" asChild>
          <Link to="/login">ログインへ</Link>
        </Button>
      </main>
    )

  // Magazines are kept only in the library once it has moved.
  const ready = mode === 'sealed'

  return (
    <main className="mx-auto max-w-5xl px-5 py-8 sm:px-6 sm:py-12">
      <BackLink to="/">ホームへ戻る</BackLink>
      <header>
        <p className="flex items-center gap-2 text-sm text-muted-foreground">
          <Newspaper className="size-4" /> Magazines
        </p>
        <h1 className="mt-1 text-3xl font-semibold tracking-tight">雑誌</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          {magazines.length}冊を登録中
        </p>
      </header>

      <div className="mt-6">
        <LibraryKindNav current="magazines" />
      </div>

      {!ready ? (
        <p className="mt-8 rounded-2xl border p-6 text-sm text-muted-foreground">
          雑誌は、蔵書の移行を済ませると登録できます。移行は「本」のページから行えます。
        </p>
      ) : (
        <section
          aria-label="雑誌を登録"
          className="mt-8 rounded-2xl border p-4 sm:p-6"
        >
          <label className="text-sm font-medium" htmlFor="magazine-code">
            雑誌のバーコードを読み取る
          </label>
          <div className="mt-2 flex flex-col gap-2 sm:flex-row">
            <input
              id="magazine-code"
              ref={scanRef}
              className={inputClassName}
              inputMode="numeric"
              placeholder="4912099710165"
              value={scanValue}
              onChange={(event) => setScanValue(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  event.preventDefault()
                  submitScan(event.currentTarget.value)
                }
              }}
              autoComplete="off"
            />
            <Button
              className="shrink-0"
              onClick={() => submitScan(scanValue)}
              disabled={!scanValue.trim()}
            >
              <Search /> 読み取る
            </Button>
            <Button
              className="shrink-0"
              variant="outline"
              onClick={() => setShowScanner(true)}
            >
              <Camera /> カメラで読む
            </Button>
          </div>
          <p className="mt-2 text-xs text-muted-foreground">
            裏表紙の「491」から始まるバーコードです。右側の短いバーコードからは本体価格を読み取ります。
          </p>
          <Button
            className="mt-3"
            variant="outline"
            size="sm"
            onClick={() => {
              setError(undefined)
              setNotice(undefined)
              setDraft(withLabel(blankIssue()))
            }}
          >
            <Plus /> バーコードなしで登録
          </Button>
        </section>
      )}

      {error && (
        <p
          role="alert"
          className="mt-4 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800"
        >
          {error}
        </p>
      )}
      {notice && (
        <p
          role="status"
          className="mt-4 rounded-xl border bg-muted/50 p-4 text-sm"
        >
          {notice}
        </p>
      )}

      {ready && draft && (
        <form
          aria-label="登録する号"
          className="mt-6 rounded-2xl border p-4 sm:p-6"
          onSubmit={save}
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
                onChange={(event) =>
                  update({ locationName: event.target.value })
                }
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
            <Button
              type="button"
              variant="outline"
              onClick={() => setDraft(undefined)}
            >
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
      )}

      <section aria-labelledby="magazines-heading" className="mt-10">
        <h2 id="magazines-heading" className="text-lg font-semibold">
          登録済み
        </h2>
        {list.error && (
          <p role="alert" className="mt-4 text-sm">
            {list.error}{' '}
            <Button variant="outline" onClick={() => void cache.load()}>
              再試行
            </Button>
          </p>
        )}
        {!list.data && list.loading ? (
          <Loading className="mt-4" label="雑誌を読み込み中…" />
        ) : !list.data ? null : magazines.length === 0 ? (
          <div className="mt-4 rounded-2xl border border-dashed p-10 text-center text-sm text-muted-foreground">
            まだ雑誌がありません。裏表紙のバーコードを読み取って登録しましょう。
          </div>
        ) : (
          <BookList
            books={magazines}
            view={view}
            onViewChange={(next) =>
              void navigate({ search: next, replace: true, resetScroll: false })
            }
          />
        )}
      </section>

      {showScanner && (
        <MagazineScanner
          onClose={() => setShowScanner(false)}
          onDetected={(code, addOn) => {
            setShowScanner(false)
            openIssue(code, addOn)
          }}
        />
      )}
    </main>
  )
}
