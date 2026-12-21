import { createFileRoute } from '@tanstack/react-router'
import { useCallback, useEffect, useState } from 'react'
import { Package, Plus } from 'lucide-react'

import { inputClassName } from '#/components/auth-card'
import { BackLink } from '#/components/back-link'
import { ConfirmDialog } from '#/components/confirm-dialog'
import { ItemCard } from '#/components/items/item-card'
import { ItemForm } from '#/components/items/item-form'
import { statuses } from '#/components/items/item-statuses'
import { Loading } from '#/components/loading'
import { RecordMessages } from '#/components/records/record-messages'
import { RecordPager } from '#/components/records/record-pager'
import { SpaceGate } from '#/components/space-gate'
import { Button } from '#/components/ui/button'
import { authClient } from '#/lib/auth-client'
import { changedFields } from '#/lib/items'
import type { ItemView } from '#/lib/items/item-types'
import { itemsRequest, itemsRoute } from '#/lib/items-route'
import type { ListPage } from '#/lib/sealed-records/list-page'
import { useRecordList } from '#/lib/use-record-list'

export const Route = createFileRoute('/items')({ component: GatedItems })

function GatedItems() {
  return (
    <SpaceGate
      route={itemsRoute}
      title="日用品・食品"
      opening="品目を開いています…"
    >
      <Items />
    </SpaceGate>
  )
}

/** A change of the items, answered in this tab. */
const change = (path: string, method: string, body?: unknown) =>
  itemsRequest<unknown>(path, {
    method,
    body: body === undefined ? undefined : JSON.stringify(body),
  })

const itemPath = (item: ItemView) => `/${encodeURIComponent(item.id)}`

/** The list's filter as the API takes it. */
function queryOf(filter: string) {
  if (filter === 'due') return 'due=true'
  if (filter === 'all') return ''
  return `status=${filter}`
}

function Items() {
  const session = authClient.useSession()
  const userId = session.data?.user.id
  const [filter, setFilter] = useState('active')
  const read = useCallback(
    (page: ListPage) => {
      const query = new URLSearchParams(queryOf(filter))
      query.set('limit', String(page.limit))
      query.set('offset', String(page.offset))
      return itemsRequest<ItemView[]>(`?${query}`)
    },
    [filter],
  )
  const list = useRecordList({ owner: userId, read })
  const [editor, setEditor] = useState<{ item?: ItemView } | null>(null)
  /** The item asked about, before it is deleted. */
  const [deleting, setDeleting] = useState<ItemView | null>(null)
  // Nothing typed for one account is left open for the next.
  useEffect(() => {
    setEditor(null)
    setDeleting(null)
  }, [userId])

  async function mutate(action: () => Promise<unknown>, done: string) {
    const changed = await list.run(action, {
      done,
      failed: '操作に失敗しました。',
    })
    if (changed) {
      setEditor(null)
      list.showFirst()
    }
    return changed
  }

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
          disabled={list.busy}
          onClick={() => {
            setEditor({})
            list.clearMessages()
          }}
        >
          <Plus /> 品目を登録
        </Button>
      </header>
      <p className="mt-5 text-sm text-muted-foreground">
        日数は24時間単位です。使用日数と期限の両方を設定すると早い方が目安になります。食品の安全性を判定するものではありません。
      </p>
      <RecordMessages error={list.error} notice={list.notice} />
      {editor && (
        <ItemForm
          key={editor.item?.id ?? 'new'}
          item={editor.item}
          busy={list.busy}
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
                original
                  ? change(itemPath(original), 'PATCH', patch)
                  : change('', 'POST', patch),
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
              disabled={list.busy}
              onChange={(event) => {
                setFilter(event.target.value)
                list.setOffset(0)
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
            disabled={list.loading || list.busy}
            onClick={list.reload}
          >
            一覧を更新
          </Button>
        </div>
        {list.loading ? (
          <Loading className="mt-6" />
        ) : list.error ? (
          <p className="mt-6 text-sm">一覧を更新して再試行できます。</p>
        ) : list.records.length === 0 ? (
          <p className="mt-6 rounded-2xl border border-dashed p-8 text-center text-muted-foreground">
            該当する品目はありません。
          </p>
        ) : (
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            {list.records.map((item) => (
              <ItemCard
                key={item.id}
                item={item}
                busy={list.busy}
                onEdit={() => {
                  setEditor({ item })
                  list.setError('')
                }}
                onStatus={(status) =>
                  void mutate(
                    () => change(itemPath(item), 'PATCH', { status }),
                    `${statuses[status]}に変更しました。`,
                  )
                }
                onAcknowledge={() =>
                  void mutate(
                    () => change(`${itemPath(item)}/acknowledge`, 'POST'),
                    '通知を確認済みにしました。',
                  )
                }
                onDelete={() => {
                  list.clearMessages()
                  setDeleting(item)
                }}
              />
            ))}
          </div>
        )}
        <RecordPager list={list} />
      </section>
      <ConfirmDialog
        open={!!deleting}
        title="この品目を削除しますか？"
        confirmLabel="削除する"
        workingLabel="削除中…"
        working={list.busy}
        error={list.error}
        onConfirm={() => {
          if (!deleting) return
          void mutate(
            () => change(itemPath(deleting), 'DELETE'),
            '削除しました。',
          ).then((deleted) => {
            if (deleted) setDeleting(null)
          })
        }}
        onClose={() => setDeleting(null)}
      >
        <p>「{deleting?.name}」を削除します。この操作は元に戻せません。</p>
      </ConfirmDialog>
    </main>
  )
}
