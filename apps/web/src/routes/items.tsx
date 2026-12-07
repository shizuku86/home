import { createFileRoute, Link } from '@tanstack/react-router'
import { useEffect, useState } from 'react'
import { Package, Plus } from 'lucide-react'
import { Loading, PageLoading } from '#/components/loading'
import { BackLink } from '#/components/back-link'
import { inputClassName } from '#/components/auth-card'
import { Button } from '#/components/ui/button'
import { authClient } from '#/lib/auth-client'
import { KeyUnlock } from '#/components/key-forms'
import { itemsRequest, itemsRoute } from '#/lib/items-route'
import { changedFields, localDateTime } from '#/lib/items'
import type { Item, ItemInput } from '#/lib/items'

export const Route = createFileRoute('/items')({ component: Items })
const statuses = { active: '使用中', consumed: '使い切り', discarded: '廃棄' }
const pageSize = 50
const dateLabel = (value: string | null) =>
  value ? new Date(value).toLocaleString('ja-JP') : '未設定'
function request(path: string, options?: RequestInit) {
  return itemsRequest<unknown>(path, {
    method: options?.method,
    body: typeof options?.body === 'string' ? options.body : undefined,
    signal: options?.signal ?? undefined,
  })
}

function Items() {
  const session = authClient.useSession()
  const userId = session.data?.user.id
  const [items, setItems] = useState<Item[]>([])
  const [filter, setFilter] = useState('active')
  const [offset, setOffset] = useState(0)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [editor, setEditor] = useState<{ item?: Item } | null>(null)
  const [revision, setRevision] = useState(0)
  const where = itemsRoute.useStatus()
  useEffect(() => {
    if (!userId || where === 'opening' || where === 'locked') return
    const controller = new AbortController()
    setLoading(true)
    setError('')
    const query = new URLSearchParams({
      limit: String(pageSize),
      offset: String(offset),
    })
    if (filter === 'due') query.set('due', 'true')
    else if (filter !== 'all') query.set('status', filter)
    request(`?${query}`, { signal: controller.signal })
      .then((data) => {
        if (!controller.signal.aborted) setItems(data as Item[])
      })
      .catch((cause: unknown) => {
        if (!controller.signal.aborted)
          setError(
            cause instanceof Error
              ? cause.message
              : '一覧を取得できませんでした。',
          )
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false)
      })
    return () => controller.abort()
  }, [userId, filter, offset, revision, where])

  async function mutate(action: () => Promise<unknown>, message: string) {
    setBusy(true)
    setError('')
    setNotice('')
    try {
      await action()
      setEditor(null)
      setNotice(message)
      setOffset(0)
      setRevision((value) => value + 1)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '操作に失敗しました。')
    } finally {
      setBusy(false)
    }
  }
  if (session.isPending) return <PageLoading label="確認中…" />
  if (!session.data)
    return (
      <main className="mx-auto max-w-xl px-6 py-16">
        <h1 className="text-2xl font-semibold">ログインが必要です</h1>
        <Button className="mt-6" asChild>
          <Link to="/login">ログインへ</Link>
        </Button>
      </main>
    )
  if (where === 'opening') return <PageLoading label="品目を開いています…" />
  if (where === 'locked')
    return (
      <main className="mx-auto max-w-xl px-6 py-16">
        <h1 className="text-2xl font-semibold">日用品・食品</h1>
        <KeyUnlock />
      </main>
    )
  return (
    <main className="mx-auto max-w-5xl px-5 py-8 sm:px-6 sm:py-12">
      <BackLink to="/">ホームへ戻る</BackLink>
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            <Package className="size-4" /> Items
          </p>
          <h1 className="mt-1 text-3xl font-semibold">日用品・食品</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            使用開始日や期限、交換・確認の目安を記録します。
          </p>
        </div>
        <Button
          disabled={busy}
          onClick={() => {
            setEditor({})
            setError('')
            setNotice('')
          }}
        >
          <Plus /> 品目を登録
        </Button>
      </header>
      <p className="mt-5 text-sm text-muted-foreground">
        日数は24時間単位です。使用日数と期限の両方を設定すると早い方が目安になります。食品の安全性を判定するものではありません。
      </p>
      {error && (
        <p
          role="alert"
          className="mt-4 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800"
        >
          {error}
        </p>
      )}
      {notice && (
        <p role="status" className="mt-4 rounded-xl border p-4 text-sm">
          {notice}
        </p>
      )}
      {editor && (
        <ItemForm
          key={editor.item?.id ?? 'new'}
          item={editor.item}
          busy={busy}
          onCancel={() => setEditor(null)}
          onSave={(input) => {
            const original = editor.item
            const patch = original ? changedFields(original, input) : input
            if (Object.keys(patch).length === 0) {
              setEditor(null)
              return
            }
            void mutate(
              () =>
                request(original ? `/${encodeURIComponent(original.id)}` : '', {
                  method: original ? 'PATCH' : 'POST',
                  body: JSON.stringify(patch),
                }),
              original ? '更新しました。' : '登録しました。',
            )
          }}
        />
      )}
      <section className="mt-8" aria-label="登録済み品目">
        <div className="flex flex-wrap items-center gap-3">
          <label className="text-sm">
            表示
            <select
              className={`${inputClassName} ml-2 w-auto`}
              value={filter}
              disabled={busy}
              onChange={(event) => {
                setFilter(event.target.value)
                setOffset(0)
              }}
            >
              <option value="active">使用中</option>
              <option value="due">通知対象</option>
              <option value="consumed">使い切り</option>
              <option value="discarded">廃棄</option>
              <option value="all">すべて</option>
            </select>
          </label>
          <Button
            variant="outline"
            disabled={loading || busy}
            onClick={() => setRevision((value) => value + 1)}
          >
            一覧を更新
          </Button>
        </div>
        {loading ? (
          <Loading className="mt-6" />
        ) : error ? (
          <p className="mt-6 text-sm">一覧を更新して再試行できます。</p>
        ) : items.length === 0 ? (
          <p className="mt-6 rounded-2xl border border-dashed p-8 text-center text-muted-foreground">
            該当する品目はありません。
          </p>
        ) : (
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            {items.map((item) => (
              <article key={item.id} className="min-w-0 rounded-2xl border p-5">
                <h2 className="break-words text-lg font-semibold">
                  {item.name}
                </h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  {statuses[item.status]}
                  {item.category ? ` · ${item.category}` : ''}
                </p>
                <dl className="mt-4 grid grid-cols-[auto_1fr] gap-x-3 gap-y-2 text-sm">
                  <dt>使用開始</dt>
                  <dd>{dateLabel(item.startedAt)}</dd>
                  <dt>使用日数</dt>
                  <dd>
                    {item.lifetimeDays === null
                      ? '未設定'
                      : `${item.lifetimeDays}日`}
                  </dd>
                  <dt>期限</dt>
                  <dd>{dateLabel(item.expiresAt)}</dd>
                  <dt>事前通知</dt>
                  <dd>{item.reminderLeadDays}日前</dd>
                  <dt>通知時刻</dt>
                  <dd>{dateLabel(item.remindAt)}</dd>
                  <dt>確認済み</dt>
                  <dd>{dateLabel(item.notifiedAt)}</dd>
                </dl>
                {item.notes && (
                  <p className="mt-4 whitespace-pre-wrap break-words text-sm">
                    {item.notes}
                  </p>
                )}
                <div className="mt-5 flex flex-wrap gap-2">
                  <Button
                    variant="outline"
                    disabled={busy}
                    onClick={() => {
                      setEditor({ item })
                      setError('')
                    }}
                  >
                    編集
                  </Button>
                  {item.status === 'active' && (
                    <>
                      {(['consumed', 'discarded'] as const).map((status) => (
                        <Button
                          key={status}
                          variant="outline"
                          disabled={busy}
                          onClick={() =>
                            void mutate(
                              () =>
                                request(`/${encodeURIComponent(item.id)}`, {
                                  method: 'PATCH',
                                  body: JSON.stringify({ status }),
                                }),
                              `${statuses[status]}に変更しました。`,
                            )
                          }
                        >
                          {statuses[status]}
                        </Button>
                      ))}
                    </>
                  )}
                  {item.status === 'active' &&
                    item.remindAt &&
                    Date.parse(item.remindAt) <= Date.now() &&
                    !item.notifiedAt && (
                      <Button
                        disabled={busy}
                        onClick={() =>
                          void mutate(
                            () =>
                              request(
                                `/${encodeURIComponent(item.id)}/acknowledge`,
                                { method: 'POST' },
                              ),
                            '通知を確認済みにしました。',
                          )
                        }
                      >
                        通知を確認済みにする
                      </Button>
                    )}
                  <Button
                    variant="outline"
                    disabled={busy}
                    onClick={() => {
                      if (
                        window.confirm(
                          `「${item.name}」を削除しますか？元に戻せません。`,
                        )
                      )
                        void mutate(
                          () =>
                            request(`/${encodeURIComponent(item.id)}`, {
                              method: 'DELETE',
                            }),
                          '削除しました。',
                        )
                    }}
                  >
                    削除
                  </Button>
                </div>
              </article>
            ))}
          </div>
        )}
        <div className="mt-5 flex items-center gap-3">
          <Button
            variant="outline"
            disabled={offset === 0 || loading || busy}
            onClick={() => setOffset((value) => Math.max(0, value - pageSize))}
          >
            前へ
          </Button>
          <span className="text-sm">{offset / pageSize + 1}ページ</span>
          <Button
            variant="outline"
            disabled={
              loading ||
              busy ||
              !!error ||
              items.length < pageSize ||
              offset + pageSize > 1000000
            }
            onClick={() => setOffset((value) => value + pageSize)}
          >
            次へ
          </Button>
        </div>
      </section>
    </main>
  )
}

function ItemForm({
  item,
  busy,
  onCancel,
  onSave,
}: {
  item?: Item
  busy: boolean
  onCancel: () => void
  onSave: (input: ItemInput) => void
}) {
  const [validation, setValidation] = useState('')
  return (
    <form
      className="mt-6 rounded-2xl border p-5"
      onSubmit={(event) => {
        event.preventDefault()
        const data = new FormData(event.currentTarget)
        const value = (key: string) => String(data.get(key) ?? '').trim()
        if (!value('name')) {
          setValidation('品名を入力してください。')
          return
        }
        if (value('lifetimeDays') && !value('startedAt')) {
          setValidation('使用日数を指定する場合は使用開始日時が必要です。')
          return
        }
        setValidation('')
        onSave({
          name: value('name'),
          category: value('category') || null,
          notes: value('notes') || null,
          startedAt: value('startedAt')
            ? new Date(value('startedAt')).toISOString()
            : null,
          expiresAt: value('expiresAt')
            ? new Date(value('expiresAt')).toISOString()
            : null,
          lifetimeDays: value('lifetimeDays')
            ? Number(value('lifetimeDays'))
            : null,
          reminderLeadDays: Number(value('reminderLeadDays')),
          status: value('status') as ItemInput['status'],
        })
      }}
    >
      <h2 className="mb-4 text-lg font-semibold">
        {item ? '品目を編集' : '品目を登録'}
      </h2>
      {validation && (
        <p role="alert" className="mb-4 text-sm text-red-800">
          {validation}
        </p>
      )}
      <fieldset disabled={busy} className="grid gap-4 sm:grid-cols-2">
        <Field label="品名">
          <input
            className={inputClassName}
            name="name"
            required
            maxLength={300}
            defaultValue={item?.name}
          />
        </Field>
        <Field label="分類（任意）">
          <input
            className={inputClassName}
            name="category"
            maxLength={100}
            placeholder="タオル、食品など"
            defaultValue={item?.category ?? ''}
          />
        </Field>
        <Field label="使用開始日時（任意）">
          <input
            className={inputClassName}
            name="startedAt"
            type="datetime-local"
            step="0.001"
            defaultValue={localDateTime(item?.startedAt ?? null)}
          />
        </Field>
        <Field label="使用日数（任意）">
          <input
            className={inputClassName}
            name="lifetimeDays"
            type="number"
            min={1}
            max={36500}
            step={1}
            defaultValue={item?.lifetimeDays ?? ''}
            onChange={(event) => {
              const start = event.currentTarget.form?.elements.namedItem(
                'startedAt',
              ) as HTMLInputElement | null
              if (start) start.required = event.target.value !== ''
            }}
          />
        </Field>
        <Field label="期限日時（任意）">
          <input
            className={inputClassName}
            name="expiresAt"
            type="datetime-local"
            step="0.001"
            defaultValue={localDateTime(item?.expiresAt ?? null)}
          />
        </Field>
        <Field label="何日前に通知するか">
          <input
            className={inputClassName}
            name="reminderLeadDays"
            type="number"
            required
            min={0}
            max={36500}
            step={1}
            defaultValue={item?.reminderLeadDays ?? 0}
          />
        </Field>
        <Field label="状態">
          <select
            className={inputClassName}
            name="status"
            defaultValue={item?.status ?? 'active'}
          >
            {Object.entries(statuses).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </Field>
        <Field label="メモ（任意）">
          <textarea
            className={`${inputClassName} min-h-24 py-2`}
            name="notes"
            maxLength={5000}
            defaultValue={item?.notes ?? ''}
          />
        </Field>
      </fieldset>
      <p className="mt-3 text-xs text-muted-foreground">
        日時は端末のタイムゾーンで入力・表示します。期限なしでも登録できます。予定や状態を変更すると通知の確認済み状態が解除されます。
      </p>
      <div className="mt-5 flex justify-end gap-2">
        <Button
          type="button"
          variant="outline"
          disabled={busy}
          onClick={onCancel}
        >
          キャンセル
        </Button>
        <Button type="submit" disabled={busy}>
          {busy ? '保存中…' : '保存'}
        </Button>
      </div>
    </form>
  )
}
function Field({
  label,
  children,
}: {
  label: string
  children: React.ReactNode
}) {
  return (
    <label>
      <span className="mb-1.5 block text-sm font-medium">{label}</span>
      {children}
    </label>
  )
}
