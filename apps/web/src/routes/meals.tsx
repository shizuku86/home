import { createFileRoute, Link } from '@tanstack/react-router'
import { useEffect, useRef, useState } from 'react'
import { ImagePlus } from 'lucide-react'
import { Loading, PageLoading } from '#/components/loading'
import { inputClassName } from '#/components/auth-card'
import { Button } from '#/components/ui/button'
import { KeyUnlock } from '#/components/key-forms'
import { authClient } from '#/lib/auth-client'
import {
  foodAddPhoto,
  foodPhotoUrl,
  foodRemovePhoto,
  foodRequest,
  useFoodRoute,
} from '#/lib/food'
import { photosPerRecord, shrinkPhoto } from '#/lib/photo'

export const Route = createFileRoute('/meals')({ component: Meals })
type RecordInput = {
  content: string
  amount: number
  recordedOn: string
  recipe?: string
  timesEaten?: number
}
interface Photo {
  id: string
  url: string
}
type FoodRecord = RecordInput & {
  id: string
  costPerMeal?: number | null
  photos?: Photo[]
}
/**
 * Photos changed in the form, applied when the record is saved, one by
 * one: each says when it is done, so a second try sends only the rest.
 */
interface PhotoChanges {
  added: { blob: Blob; onSent: (photo: Photo) => void }[]
  removed: { id: string; onGone: () => void }[]
}
type Kind = 'meals' | 'cooking'
const yen = (value: number) =>
  `${value.toLocaleString('ja-JP', { maximumFractionDigits: 2 })}円`
/** The records API, wherever the records are (see lib/food.ts). */
function request(
  kind: Kind,
  path: string,
  options?: { method?: string; body?: string; signal?: AbortSignal },
): Promise<FoodRecord[]> {
  return foodRequest<FoodRecord[]>(kind, path, options)
}
function Meals() {
  const session = authClient.useSession()
  const userId = session.data?.user.id
  // Where the records are: read again when they move or the keys open.
  const where = useFoodRoute()
  const [kind, setKind] = useState<Kind>('meals')
  const [records, setRecords] = useState<FoodRecord[]>([])
  const [offset, setOffset] = useState(0)
  const [revision, setRevision] = useState(0)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [editor, setEditor] = useState<{
    /** Which form this is: kept when a new record gets its id. */
    key: string
    record?: FoodRecord
  } | null>(null)
  useEffect(() => {
    setRecords([])
    setEditor(null)
    if (!userId || where === 'opening' || where === 'locked') return
    const controller = new AbortController()
    setLoading(true)
    setError('')
    request(kind, `?limit=50&offset=${offset}`, { signal: controller.signal })
      .then((data) => {
        if (!controller.signal.aborted) setRecords(data)
      })
      .catch((cause: unknown) => {
        if (!controller.signal.aborted)
          setError(
            cause instanceof Error ? cause.message : '取得に失敗しました。',
          )
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false)
      })
    return () => controller.abort()
  }, [userId, kind, offset, revision, where])
  if (session.isPending) return <PageLoading label="確認中…" />
  if (!session.data)
    return (
      <main className="mx-auto max-w-xl px-6 py-16">
        <h1 className="text-2xl font-semibold">ログインが必要です</h1>
        <Button asChild className="mt-6">
          <Link to="/login">ログインへ</Link>
        </Button>
      </main>
    )
  if (where === 'opening') return <PageLoading label="記録を開いています…" />
  if (where === 'locked')
    return (
      <main className="mx-auto max-w-xl px-6 py-16">
        <h1 className="text-2xl font-semibold">食事・自炊記録</h1>
        <KeyUnlock />
      </main>
    )
  const cooking = kind === 'cooking'
  async function save(input: RecordInput, photos: PhotoChanges) {
    setBusy(true)
    setError('')
    setNotice('')
    try {
      const saved = (await request(
        kind,
        editor?.record ? `/${encodeURIComponent(editor.record.id)}` : '',
        {
          method: editor?.record ? 'PATCH' : 'POST',
          body: JSON.stringify(input),
        },
      )) as unknown as FoodRecord
      // From here on the form edits the saved record, so trying again after
      // a failed photo never registers the record a second time.
      setEditor((current) => current && { ...current, record: saved })
      // The record first, then its photos: a photo needs the record's id.
      const unsent =
        '記録は保存しました。写真の一部を反映できませんでした。もう一度「保存」を押すと、残りを反映します。'
      for (const item of photos.removed) {
        await foodRemovePhoto(kind, saved.id, item.id).catch(() => {
          throw new Error(unsent)
        })
        item.onGone()
      }
      for (const item of photos.added) {
        const photo = await foodAddPhoto(kind, saved.id, item.blob).catch(
          () => {
            throw new Error(unsent)
          },
        )
        item.onSent(photo)
      }
      setEditor(null)
      setOffset(0)
      setRevision((value) => value + 1)
      setNotice('保存しました。')
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '保存に失敗しました。')
    } finally {
      setBusy(false)
    }
  }
  return (
    <main className="mx-auto max-w-5xl px-5 py-8 sm:px-6 sm:py-12">
      <h1 className="text-3xl font-semibold">食事・自炊記録</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        食べた内容や金額、自炊のレシピと一食あたりの材料費を記録します。
      </p>
      <div
        className="mt-6 flex flex-wrap gap-2"
        role="group"
        aria-label="記録の種類"
      >
        {(['meals', 'cooking'] as const).map((value) => (
          <Button
            key={value}
            variant={kind === value ? 'default' : 'outline'}
            aria-pressed={kind === value}
            disabled={busy}
            onClick={() => {
              setKind(value)
              setOffset(0)
              setEditor(null)
              setNotice('')
            }}
          >
            {value === 'meals' ? '食事記録' : '自炊記録'}
          </Button>
        ))}
      </div>
      {error && (
        <p
          role="alert"
          className="mt-4 rounded-xl border p-4 text-sm text-red-800"
        >
          {error}
        </p>
      )}
      {notice && (
        <p role="status" className="mt-4 rounded-xl border p-4 text-sm">
          {notice}
        </p>
      )}
      <div className="mt-5 flex gap-2">
        <Button
          disabled={busy}
          onClick={() => {
            setEditor({ key: crypto.randomUUID() })
            setError('')
            setNotice('')
          }}
        >
          {cooking ? '自炊を登録' : '食事を登録'}
        </Button>
        <Button
          variant="outline"
          disabled={loading || busy}
          onClick={() => setRevision((value) => value + 1)}
        >
          一覧を更新
        </Button>
      </div>
      {editor && (
        <RecordForm
          key={`${kind}-${editor.key}`}
          cooking={cooking}
          record={editor.record}
          busy={busy}
          onCancel={() => setEditor(null)}
          onSave={(input, photos) => void save(input, photos)}
        />
      )}
      <section
        className="mt-8"
        aria-label={cooking ? '登録済み自炊' : '登録済み食事'}
      >
        <h2 className="text-xl font-semibold">
          {cooking ? '自炊記録' : '食事記録'}一覧
        </h2>
        {loading ? (
          <Loading className="mt-4" />
        ) : error ? (
          <p className="mt-4">一覧を更新して再試行できます。</p>
        ) : !records.length ? (
          <p className="mt-4 rounded-2xl border border-dashed p-8 text-center text-muted-foreground">
            記録はありません。
          </p>
        ) : (
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            {records.map((record) => (
              <article
                key={record.id}
                className="min-w-0 rounded-2xl border p-5"
              >
                {!!record.photos?.length && (
                  <PhotoStrip photos={record.photos} label={record.content} />
                )}
                <p className="text-sm text-muted-foreground">
                  {record.recordedOn}
                </p>
                <h3 className="mt-2 whitespace-pre-wrap break-words text-lg font-semibold">
                  {record.content}
                </h3>
                <p className="mt-3">
                  {cooking ? '材料費' : '金額'}：{yen(record.amount)}
                </p>
                {cooking && (
                  <>
                    <p className="mt-2 whitespace-pre-wrap break-words text-sm">
                      レシピ：{record.recipe}
                    </p>
                    <p className="mt-3">食べた回数：{record.timesEaten}回</p>
                    <p>
                      一食あたり：
                      {record.costPerMeal == null
                        ? '未計算（0回）'
                        : yen(record.costPerMeal)}
                    </p>
                  </>
                )}
                <Button
                  variant="outline"
                  className="mt-4"
                  disabled={busy}
                  onClick={() => {
                    setEditor({ key: record.id, record })
                    setError('')
                  }}
                  aria-label={`${record.content}を編集`}
                >
                  編集
                </Button>
              </article>
            ))}
          </div>
        )}
        <div className="mt-5 flex items-center gap-3">
          <Button
            variant="outline"
            disabled={busy || loading || !offset}
            onClick={() => setOffset((value) => value - 50)}
          >
            前へ
          </Button>
          <span>{offset / 50 + 1}ページ</span>
          <Button
            variant="outline"
            disabled={
              busy ||
              loading ||
              !!error ||
              records.length < 50 ||
              offset >= 1000000
            }
            onClick={() => setOffset((value) => value + 50)}
          >
            次へ
          </Button>
        </div>
      </section>
    </main>
  )
}
function RecordForm({
  cooking,
  record,
  busy,
  onCancel,
  onSave,
}: {
  cooking: boolean
  record?: FoodRecord
  busy: boolean
  onCancel: () => void
  onSave: (input: RecordInput, photos: PhotoChanges) => void
}) {
  const [removed, setRemoved] = useState<string[]>([])
  const [added, setAdded] = useState<{ blob: Blob; preview: string }[]>([])
  // Changes already applied by an earlier try that did not finish.
  const [gone, setGone] = useState<string[]>([])
  const [sent, setSent] = useState<Photo[]>([])
  const [photoError, setPhotoError] = useState('')
  const [preparing, setPreparing] = useState(false)
  const saved = record?.photos ?? []
  const kept = [
    ...saved,
    ...sent.filter((photo) => !saved.some((other) => other.id === photo.id)),
  ].filter((photo) => !removed.includes(photo.id) && !gone.includes(photo.id))
  const room = photosPerRecord - kept.length - added.length
  const previews = useRef<string[]>([])
  useEffect(
    () => () => previews.current.forEach((url) => URL.revokeObjectURL(url)),
    [],
  )
  async function addFiles(files: FileList | null) {
    if (!files?.length) return
    setPhotoError('')
    setPreparing(true)
    try {
      const chosen = [...files].slice(0, Math.max(0, room))
      const next: { blob: Blob; preview: string }[] = []
      for (const file of chosen) {
        const blob = await shrinkPhoto(file)
        const preview = URL.createObjectURL(blob)
        previews.current.push(preview)
        next.push({ blob, preview })
      }
      setAdded((current) => [...current, ...next])
      if (files.length > chosen.length)
        setPhotoError(`写真は1件に${photosPerRecord}枚までです。`)
    } catch (cause) {
      setPhotoError(
        cause instanceof Error ? cause.message : '写真を読み込めませんでした。',
      )
    } finally {
      setPreparing(false)
    }
  }
  return (
    <form
      className="mt-6 rounded-2xl border p-5"
      onSubmit={(event) => {
        event.preventDefault()
        const data = new FormData(event.currentTarget)
        onSave(
          {
            content: String(data.get('content')).trim(),
            amount: Number(data.get('amount')),
            recordedOn: String(data.get('recordedOn')),
            ...(cooking
              ? {
                  recipe: String(data.get('recipe')).trim(),
                  timesEaten: Number(data.get('timesEaten')),
                }
              : {}),
          },
          {
            added: added.map((item) => ({
              blob: item.blob,
              onSent: (photo) => {
                setAdded((items) => items.filter((other) => other !== item))
                setSent((photos) => [...photos, photo])
              },
            })),
            removed: removed.map((id) => ({
              id,
              onGone: () => {
                setRemoved((ids) => ids.filter((other) => other !== id))
                setGone((ids) => [...ids, id])
              },
            })),
          },
        )
      }}
    >
      <h2 className="mb-4 text-lg font-semibold">
        {record ? '記録を編集' : '記録を登録'}
      </h2>
      <fieldset disabled={busy} className="grid gap-4 sm:grid-cols-2">
        <label>
          <span className="mb-1.5 block text-sm font-medium">
            食べた内容・料理名
          </span>
          <textarea
            className={inputClassName}
            name="content"
            required
            maxLength={5000}
            defaultValue={record?.content}
          />
        </label>
        <label>
          <span className="mb-1.5 block text-sm font-medium">日付</span>
          <input
            className={inputClassName}
            name="recordedOn"
            type="date"
            required
            defaultValue={
              record?.recordedOn ??
              new Date(Date.now() - new Date().getTimezoneOffset() * 60000)
                .toISOString()
                .slice(0, 10)
            }
          />
        </label>
        <label>
          <span className="mb-1.5 block text-sm font-medium">
            {cooking ? '材料費（円）' : '金額（円）'}
          </span>
          <input
            className={inputClassName}
            name="amount"
            type="number"
            required
            min={0}
            max={100000000}
            step={1}
            defaultValue={record?.amount}
          />
        </label>
        {cooking && (
          <>
            <label>
              <span className="mb-1.5 block text-sm font-medium">
                食べた回数
              </span>
              <input
                className={inputClassName}
                name="timesEaten"
                type="number"
                required
                min={0}
                max={100000}
                step={1}
                defaultValue={record?.timesEaten ?? 0}
              />
            </label>
            <label className="sm:col-span-2">
              <span className="mb-1.5 block text-sm font-medium">レシピ</span>
              <textarea
                className={`${inputClassName} min-h-32 py-2`}
                name="recipe"
                required
                maxLength={20000}
                defaultValue={record?.recipe}
              />
            </label>
          </>
        )}
      </fieldset>
      {cooking && (
        <p className="mt-3 text-sm text-muted-foreground">
          一食あたり＝材料費÷食べた回数。0回の場合は未計算です。表示は小数第2位までです。
        </p>
      )}
      <fieldset className="mt-5" disabled={busy}>
        <legend className="mb-1.5 text-sm font-medium">
          写真（{photosPerRecord}枚まで）
        </legend>
        <ul className="flex flex-wrap gap-3">
          {kept.map((photo, index) => (
            <li className="w-28" key={photo.id}>
              <PhotoImage
                alt={`保存済みの写真${index + 1}`}
                className="aspect-square w-full rounded-lg border object-cover"
                url={photo.url}
              />
              <Button
                className="mt-1 w-full"
                size="sm"
                type="button"
                variant="ghost"
                onClick={() => setRemoved((ids) => [...ids, photo.id])}
              >
                この写真を外す
              </Button>
            </li>
          ))}
          {added.map((item, index) => (
            <li className="w-28" key={item.preview}>
              <img
                alt={`追加する写真${index + 1}`}
                className="aspect-square w-full rounded-lg border object-cover"
                src={item.preview}
              />
              <Button
                className="mt-1 w-full"
                size="sm"
                type="button"
                variant="ghost"
                onClick={() =>
                  setAdded((items) => items.filter((other) => other !== item))
                }
              >
                追加をやめる
              </Button>
            </li>
          ))}
        </ul>
        <label
          className={`mt-3 inline-flex min-h-9 cursor-pointer items-center gap-2 rounded-md border px-3 text-sm font-medium hover:bg-accent has-[:disabled]:cursor-default has-[:disabled]:opacity-50 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring`}
        >
          <ImagePlus className="size-4" />
          {preparing ? '写真を準備中…' : '写真を追加'}
          <input
            accept="image/*"
            className="sr-only"
            disabled={room <= 0 || preparing}
            multiple
            type="file"
            onChange={(event) => {
              void addFiles(event.target.files)
              event.target.value = ''
            }}
          />
        </label>
        <p className="mt-1.5 text-xs text-muted-foreground">
          写真は自動で小さくしてから送ります。追加・外した写真は「保存」で反映されます。
        </p>
        {photoError && (
          <p className="mt-1.5 text-sm text-destructive" role="alert">
            {photoError}
          </p>
        )}
      </fieldset>
      <div className="mt-5 flex justify-end gap-2">
        <Button
          type="button"
          variant="outline"
          disabled={busy}
          onClick={onCancel}
        >
          キャンセル
        </Button>
        <Button type="submit" disabled={busy || preparing}>
          {busy ? '保存中…' : '保存'}
        </Button>
      </div>
    </form>
  )
}

/** A record's photos, small, in a row that scrolls sideways when long. */
function PhotoStrip({ photos, label }: { photos: Photo[]; label: string }) {
  return (
    <ul
      aria-label={`${label}の写真`}
      className="-mx-1 mb-3 flex gap-2 overflow-x-auto px-1"
    >
      {photos.map((photo, index) => (
        <li className="shrink-0" key={photo.id}>
          <PhotoImage
            alt={`${label}の写真${index + 1}`}
            className="size-24 rounded-lg border object-cover"
            url={photo.url}
          />
        </li>
      ))}
    </ul>
  )
}

/**
 * A photo: an encrypted one is read and opened in this tab first (a blank
 * square of the same size meanwhile, so nothing moves).
 */
function PhotoImage({
  url,
  alt,
  className,
}: {
  url: string
  alt: string
  className: string
}) {
  const sealed = url.startsWith('sealed-photo:')
  const [opened, setOpened] = useState<{ url: string; src: string }>()
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    if (!sealed) return
    let current = true
    setFailed(false)
    foodPhotoUrl(url)
      .then((src) => {
        if (current) setOpened({ url, src })
      })
      .catch(() => {
        if (current) setFailed(true)
      })
    return () => {
      current = false
    }
  }, [sealed, url])
  const src = sealed ? (opened?.url === url ? opened.src : undefined) : url
  if (!src)
    return (
      <span
        role="img"
        aria-label={failed ? `${alt}（表示できませんでした）` : alt}
        className={`${className} block bg-muted`}
      />
    )
  return <img alt={alt} className={className} loading="lazy" src={src} />
}
