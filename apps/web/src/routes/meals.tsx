import { createFileRoute } from '@tanstack/react-router'
import { useCallback, useEffect, useState } from 'react'

import { Loading } from '#/components/loading'
import { FoodKindChoice } from '#/components/meals/food-kind-choice'
import type { FoodKind, FoodRecord } from '#/components/meals/food-record'
import { FoodRecordCard } from '#/components/meals/food-record-card'
import { FoodRecordForm } from '#/components/meals/food-record-form'
import { saveFoodRecord } from '#/components/meals/save-food-record'
import { RecordMessages } from '#/components/records/record-messages'
import { RecordPager } from '#/components/records/record-pager'
import { SpaceGate } from '#/components/space-gate'
import { Button } from '#/components/ui/button'
import { authClient } from '#/lib/auth-client'
import { foodRoute } from '#/lib/food'
import { spaceCall } from '#/lib/sealed-space/space-call'
import type { ListPage } from '#/lib/sealed-records/list-page'
import { useRecordList } from '#/lib/use-record-list'

export const Route = createFileRoute('/meals')({ component: GatedMeals })

function GatedMeals() {
  return (
    <SpaceGate
      route={foodRoute}
      title="食事・自炊記録"
      opening="記録を開いています…"
    >
      <Meals />
    </SpaceGate>
  )
}

function Meals() {
  const session = authClient.useSession()
  const userId = session.data?.user.id
  const [kind, setKind] = useState<FoodKind>('meals')
  const read = useCallback(
    (page: ListPage) => spaceCall(foodRoute, (food) => food.list(kind, page)),
    [kind],
  )
  const list = useRecordList({ owner: userId, read })
  const [editor, setEditor] = useState<{
    /** Which form this is: kept when a new record gets its id. */
    key: string
    record?: FoodRecord
  } | null>(null)
  // Nothing typed for one account is left open for the next.
  useEffect(() => setEditor(null), [userId])
  const cooking = kind === 'cooking'
  return (
    <main className="mx-auto max-w-5xl px-5 py-8 sm:px-6 sm:py-12">
      <h1 className="text-3xl font-semibold">食事・自炊記録</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        食べた内容や金額、自炊のレシピと一食あたりの材料費を記録します。
      </p>
      <FoodKindChoice
        kind={kind}
        disabled={list.busy}
        onChoose={(value) => {
          setKind(value)
          list.setOffset(0)
          setEditor(null)
          list.clearMessages()
        }}
      />
      <RecordMessages error={list.error} notice={list.notice} />
      <div className="mt-5 flex gap-2">
        <Button
          disabled={list.busy}
          onClick={() => {
            setEditor({ key: crypto.randomUUID() })
            list.clearMessages()
          }}
        >
          {cooking ? '自炊を登録' : '食事を登録'}
        </Button>
        <Button
          variant="outline"
          disabled={list.loading || list.busy}
          onClick={list.reload}
        >
          一覧を更新
        </Button>
      </div>
      {editor && (
        <FoodRecordForm
          key={`${kind}-${editor.key}`}
          cooking={cooking}
          record={editor.record}
          busy={list.busy}
          onCancel={() => setEditor(null)}
          onSave={(input, photos) =>
            void list
              .run(
                () =>
                  saveFoodRecord({
                    kind,
                    existing: editor.record,
                    input,
                    photos,
                    // From here on the form edits the saved record.
                    onRecordSaved: (saved) =>
                      setEditor(
                        (current) => current && { ...current, record: saved },
                      ),
                  }),
                { done: '保存しました。', failed: '保存に失敗しました。' },
              )
              .then((saved) => {
                if (!saved) return
                setEditor(null)
                list.showFirst()
              })
          }
        />
      )}
      <section
        className="mt-8"
        aria-label={cooking ? '登録済み自炊' : '登録済み食事'}
      >
        <h2 className="text-xl font-semibold">
          {cooking ? '自炊記録' : '食事記録'}一覧
        </h2>
        {list.loading ? (
          <Loading className="mt-4" />
        ) : list.error ? (
          <p className="mt-4">一覧を更新して再試行できます。</p>
        ) : !list.records.length ? (
          <p className="mt-4 rounded-2xl border border-dashed p-8 text-center text-muted-foreground">
            記録はありません。
          </p>
        ) : (
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            {list.records.map((record) => (
              <FoodRecordCard
                key={record.id}
                record={record}
                cooking={cooking}
                busy={list.busy}
                onEdit={() => {
                  setEditor({ key: record.id, record })
                  list.setError('')
                }}
              />
            ))}
          </div>
        )}
        <RecordPager list={list} />
      </section>
    </main>
  )
}
