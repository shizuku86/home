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
import { sleepCall, sleepRoute } from '#/lib/sleep/sleep-route'
import { invalidateSleep, useSleepToday } from '#/lib/sleep/sleep-today'
import { recordedToday } from '#/lib/sleep/today-checks'
import type { SleepInput, SleepRecord } from '#/lib/sleep/sleep-types'
import type { ListPage } from '#/lib/sealed-records/list-page'
import { useRecordList } from '#/lib/use-record-list'

import { textOf } from '#/lib/text/text'
import healthText from '#/text/health.gen'

const say = textOf(healthText)
export const Route = createFileRoute('/old/health/sleep')({
  component: GatedSleep,
})

function GatedSleep() {
  return (
    <SpaceGate
      route={sleepRoute}
      title={say('health-sleep.title')}
      opening={say('health-sleep.opening')}
    >
      <Sleep />
    </SpaceGate>
  )
}

const readSleep = (page: ListPage): Promise<SleepRecord[]> =>
  sleepCall((engine) => engine.sleeps.list(page))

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
      <h1 className="text-3xl font-semibold">{say('health-sleep.title')}</h1>
      <section
        aria-label={say('health-sleep.aria-label')}
        className="mt-6 rounded-2xl border p-5"
      >
        <p className="text-sm text-muted-foreground">
          {today && !recordedToday(today)
            ? say('health-sleep.p-2')
            : say('health-sleep.p-3')}
          {today &&
            say('health-sleep.p', {
              dayStartHour: today.settings.dayStartHour,
            })}
          <Link
            className="ml-1 underline underline-offset-4"
            to="/old/settings/sleep"
          >
            {say('health-sleep.link')}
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
          {say('health-sleep.button')}
        </Button>
      </div>
      {editor && (
        <section
          aria-label={say('health-sleep.h2')}
          className="mt-6 rounded-2xl border p-5"
        >
          <h2 className="mb-4 text-lg font-semibold">
            {say('health-sleep.h2')}
          </h2>
          <SleepSessionForm
            key={editor.record.id}
            busy={busy}
            record={editor.record}
            submitLabel={say('health-sleep.submit-label')}
            onCancel={() => setEditor(null)}
            onSave={(input: SleepInput) =>
              void change(
                () =>
                  sleepCall((engine) =>
                    // An edit made elsewhere since the list was read is
                    // not lost.
                    engine.sleeps.update(editor.record.id, {
                      ...input,
                      expectedUpdatedAt: editor.record.updatedAt,
                    }),
                  ),
                {
                  done: say('health-sleep.done'),
                  failed: say('health-sleep.failed'),
                },
              ).then((saved) => {
                if (saved) setEditor(null)
              })
            }
          />
        </section>
      )}
      <section className="mt-8" aria-label={say('health-sleep.aria-label-2')}>
        <h2 className="text-xl font-semibold">{say('health-sleep.h2-2')}</h2>
        {adding ? (
          <section
            aria-label={say('health-sleep.h3')}
            className="mt-4 rounded-2xl border p-5"
          >
            <h3 className="mb-4 text-lg font-semibold">
              {say('health-sleep.h3')}
            </h3>
            <SleepSessionForm
              key={addedCount}
              busy={busy}
              submitLabel={say('health-sleep.aria-label')}
              onCancel={() => setAdding(false)}
              onSave={(input: SleepInput) =>
                void change(
                  () => sleepCall((engine) => engine.sleeps.create(input)),
                  {
                    done: say('health-sleep.done-2'),
                    failed: say('health-sleep.failed-2'),
                  },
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
            {say('health-sleep.button-2')}
          </Button>
        )}
        {list.loading ? (
          <Loading className="mt-4" />
        ) : !records.length ? (
          <p className="mt-4 rounded-2xl border border-dashed p-8 text-center text-muted-foreground">
            {list.error ? say('health-sleep.p-4') : say('health-sleep.p-5')}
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
                      sleepCall((engine) =>
                        engine.sleeps.update(record.id, {
                          sleptAt: record.sleptAt,
                          wokeAt: record.wokeAt,
                          nap,
                          expectedUpdatedAt: record.updatedAt,
                        }),
                      ),
                    {
                      done: nap
                        ? say('health-sleep.done-3')
                        : say('health-sleep.done-4'),
                      failed: say('health-sleep.failed'),
                    },
                    false,
                  )
                }
                onDelete={() =>
                  change(
                    () =>
                      sleepCall((engine) =>
                        // A change made elsewhere since the list was read
                        // is not deleted unseen.
                        engine.sleeps.remove(record.id, record.updatedAt),
                      ),
                    {
                      done: say('health-sleep.done-5'),
                      failed: say('health-sleep.failed-3'),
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
                            done: say('health-sleep.done-6'),
                            failed: say('health-sleep.failed-4'),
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
