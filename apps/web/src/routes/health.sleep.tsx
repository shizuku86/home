import { createFileRoute, Link } from '@tanstack/react-router'
import { useEffect, useState } from 'react'

import { Loading, PageLoading } from '#/components/loading'
import { RecordMessages } from '#/components/records/record-messages'
import { RecordPager } from '#/components/records/record-pager'
import { SleepAnalysis } from '#/components/sleep-analysis/sleep-analysis'
import { SleepButtons } from '#/components/sleep-buttons'
import { SleepSessionForm } from '#/components/sleep-session-form'
import { SessionCard } from '#/components/sleep/session-card'
import { SpaceGate } from '#/components/space-gate'
import { Button } from '#/components/ui/button'
import { authClient } from '#/lib/auth-client'
import { mergeNight, oneNight } from '#/lib/sleep/one-night'
import { sleepRequest, sleepRoute } from '#/lib/sleep/sleep-route'
import { invalidateSleep, useSleepToday } from '#/lib/sleep/sleep-today'
import { recordedToday } from '#/lib/sleep/today-checks'
import type { SleepInput, SleepRecord } from '#/lib/sleep/sleep-types'
import type { ListPage } from '#/lib/sealed-records/list-page'
import { useRecordList } from '#/lib/use-record-list'

export const Route = createFileRoute('/health/sleep')({ component: GatedSleep })

function GatedSleep() {
  return (
    <SpaceGate
      route={sleepRoute}
      title="睡眠"
      opening="睡眠の記録を開いています…"
    >
      <Sleep />
    </SpaceGate>
  )
}

const readSleep = (page: ListPage) =>
  sleepRequest<SleepRecord[]>(`?limit=${page.limit}&offset=${page.offset}`)

function Sleep() {
  const session = authClient.useSession()
  const userId = session.data?.user.id
  const list = useRecordList({ owner: userId, read: readSleep })
  const { records, offset, busy } = list
  const [owner, setOwner] = useState<string>()
  const [editor, setEditor] = useState<{ record: SleepRecord } | null>(null)
  const today = useSleepToday(userId)
  const [adding, setAdding] = useState(false)
  const [addedCount, setAddedCount] = useState(0)
  const { setOffset, clearMessages } = list
  useEffect(() => {
    setEditor(null)
    // Nothing typed for one account is left open for the next.
    setAdding(false)
    setOffset(0)
    clearMessages()
    setOwner(userId)
  }, [userId, setOffset, clearMessages])
  if (!userId || owner !== userId) return <PageLoading />
  const user = userId

  /** A change of the records; the list and the day's summary read again. */
  async function change(
    action: () => Promise<unknown>,
    messages: { done: string; failed: string },
    firstPage = true,
  ) {
    const changed = await list.run(async () => {
      await action()
      invalidateSleep(user)
    }, messages)
    if (!changed) return false
    if (firstPage) list.showFirst()
    else list.reload()
    return true
  }

  return (
    <main className="mx-auto max-w-5xl px-5 py-8 sm:px-6 sm:py-12">
      <h1 className="text-3xl font-semibold">睡眠</h1>
      <section aria-label="記録する" className="mt-6 rounded-2xl border p-5">
        <p className="text-sm text-muted-foreground">
          {today && !recordedToday(today)
            ? '今日はまだ記録していません。'
            : '寝るときに「おやすみ」、起きたら「おはよう」を押すと、そのあいだが睡眠時間になります。'}
          {today && `一日は${today.settings.dayStartHour}時に切り替わります。`}
          <Link
            className="ml-1 underline underline-offset-4"
            to="/settings/sleep"
          >
            設定
          </Link>
        </p>
        <div className="mt-4">
          {today ? (
            <SleepButtons
              dayStartHour={today.settings.dayStartHour}
              user={userId}
              onChange={list.showFirst}
            />
          ) : (
            <Loading />
          )}
        </div>
      </section>
      {today && (
        <SleepAnalysis
          dayStartHour={today.settings.dayStartHour}
          revision={list.revision}
        />
      )}
      <RecordMessages error={list.error} notice={list.notice} />
      <div className="mt-8 flex gap-2">
        <Button
          variant="outline"
          disabled={list.loading || busy}
          onClick={list.reload}
        >
          一覧を更新
        </Button>
      </div>
      {editor && (
        <section
          aria-label="記録を編集"
          className="mt-6 rounded-2xl border p-5"
        >
          <h2 className="mb-4 text-lg font-semibold">記録を編集</h2>
          <SleepSessionForm
            key={editor.record.id}
            busy={busy}
            record={editor.record}
            submitLabel="保存"
            onCancel={() => setEditor(null)}
            onSave={(input: SleepInput) =>
              void change(
                () =>
                  sleepRequest<SleepRecord>(
                    `/${encodeURIComponent(editor.record.id)}`,
                    {
                      method: 'PATCH',
                      // An edit made elsewhere since the list was read is
                      // not lost.
                      body: JSON.stringify({
                        ...input,
                        expectedUpdatedAt: editor.record.updatedAt,
                      }),
                    },
                  ),
                { done: '保存しました。', failed: '保存に失敗しました。' },
              ).then((saved) => {
                if (saved) setEditor(null)
              })
            }
          />
        </section>
      )}
      <section className="mt-8" aria-label="睡眠記録">
        <h2 className="text-xl font-semibold">睡眠の記録</h2>
        {adding ? (
          <section
            aria-label="睡眠を記録"
            className="mt-4 rounded-2xl border p-5"
          >
            <h3 className="mb-4 text-lg font-semibold">睡眠を記録</h3>
            <SleepSessionForm
              key={addedCount}
              busy={busy}
              submitLabel="記録する"
              onCancel={() => setAdding(false)}
              onSave={(input: SleepInput) =>
                void change(
                  () =>
                    sleepRequest<SleepRecord>('', {
                      method: 'POST',
                      body: JSON.stringify(input),
                    }),
                  { done: '記録しました。', failed: '記録できませんでした。' },
                ).then((added) => {
                  if (!added) return
                  setAddedCount((value) => value + 1)
                  setAdding(false)
                })
              }
            />
          </section>
        ) : (
          <Button
            variant="outline"
            className="mt-4"
            disabled={busy}
            onClick={() => setAdding(true)}
          >
            睡眠時間で記録する
          </Button>
        )}
        {list.loading ? (
          <Loading className="mt-4" />
        ) : !records.length ? (
          <p className="mt-4 rounded-2xl border border-dashed p-8 text-center text-muted-foreground">
            {list.error
              ? '一覧を更新して再試行してください。'
              : '記録はありません。'}
          </p>
        ) : (
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            {records.map((record, index) => (
              <SessionCard
                key={record.id}
                busy={busy}
                latest={index === 0 && offset === 0}
                record={record}
                onEdit={() => {
                  setEditor({ record })
                  clearMessages()
                }}
                onNap={(nap) =>
                  void change(
                    () =>
                      sleepRequest<SleepRecord>(
                        `/${encodeURIComponent(record.id)}`,
                        {
                          method: 'PATCH',
                          body: JSON.stringify({
                            sleptAt: record.sleptAt,
                            wokeAt: record.wokeAt,
                            nap,
                            expectedUpdatedAt: record.updatedAt,
                          }),
                        },
                      ),
                    {
                      done: nap ? '昼寝にしました。' : '昼寝から外しました。',
                      failed: '保存に失敗しました。',
                    },
                    false,
                  )
                }
                onDelete={() =>
                  change(
                    () =>
                      sleepRequest<void>(
                        // A change made elsewhere since the list was read
                        // is not deleted unseen.
                        `/${encodeURIComponent(record.id)}${
                          record.updatedAt
                            ? `?expectedUpdatedAt=${encodeURIComponent(record.updatedAt)}`
                            : ''
                        }`,
                        { method: 'DELETE' },
                      ),
                    {
                      done: '削除しました。',
                      failed: '削除できませんでした。',
                    },
                    false,
                  ).then((deleted) => {
                    // The record being edited is gone.
                    if (deleted && editor?.record.id === record.id)
                      setEditor(null)
                    return deleted
                  })
                }
                // The list is newest first: the night before is next.
                onJoin={
                  oneNight(records[index + 1], record)
                    ? () =>
                        void change(
                          () => mergeNight(records[index + 1], record),
                          {
                            done: 'ひとつの記録にまとめました。',
                            failed: 'まとめられませんでした。',
                          },
                          false,
                        )
                    : undefined
                }
              />
            ))}
          </div>
        )}
        <RecordPager list={list} />
      </section>
    </main>
  )
}
