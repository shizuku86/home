import { createFileRoute, Link } from '@tanstack/react-router'
import { useEffect, useState } from 'react'
import { Loading, PageLoading } from '#/components/loading'
import { Button } from '#/components/ui/button'
import { SleepButtons } from '#/components/sleep-buttons'
import { authClient } from '#/lib/auth-client'
import { KeyUnlock } from '#/components/key-forms'
import { SleepAnalysis } from '#/components/sleep-analysis'
import { SleepSessionForm } from '#/components/sleep-session-form'
import {
  invalidateSleep,
  mergeNight,
  oneNight,
  recordedToday,
  sleepRequest,
  sleepRoute,
  hoursText,
  timeValue,
  useSleepToday,
} from '#/lib/sleep'
import type { SleepInput, SleepRecord } from '#/lib/sleep'

export const Route = createFileRoute('/sleep')({ component: Sleep })
const request = sleepRequest
function Sleep() {
  const session = authClient.useSession()
  const userId = session.data?.user.id
  const [records, setRecords] = useState<SleepRecord[]>([])
  const [owner, setOwner] = useState<string>()
  const [offset, setOffset] = useState(0)
  const [revision, setRevision] = useState(0)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [editor, setEditor] = useState<{ record: SleepRecord } | null>(null)
  const today = useSleepToday(userId)
  // Where the records are: read again when they move or the keys open.
  const where = sleepRoute.useStatus()
  const [adding, setAdding] = useState(false)
  const [addedCount, setAddedCount] = useState(0)
  useEffect(() => {
    setRecords([])
    setEditor(null)
    // Nothing typed for one account is left open for the next.
    setAdding(false)
    setNotice('')
    setOffset(0)
    setOwner(userId)
    setError('')
  }, [userId])
  useEffect(() => {
    if (!userId) return
    const controller = new AbortController()
    setLoading(true)
    setError('')
    request<SleepRecord[]>(`?limit=50&offset=${offset}`, {
      signal: controller.signal,
    })
      .then((data) => {
        if (!controller.signal.aborted) setRecords(data)
      })
      .catch((cause: unknown) => {
        if (!controller.signal.aborted) {
          setRecords([])
          setError(
            cause instanceof Error ? cause.message : '取得に失敗しました。',
          )
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false)
      })
    return () => controller.abort()
  }, [userId, offset, revision, where])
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
  if (owner !== userId || where === 'opening') return <PageLoading />
  if (where === 'locked')
    return (
      <main className="mx-auto w-full max-w-xl px-4 py-8">
        <KeyUnlock />
      </main>
    )
  async function save(input: SleepInput) {
    setBusy(true)
    setError('')
    setNotice('')
    try {
      if (!editor) return
      await request<SleepRecord>(`/${encodeURIComponent(editor.record.id)}`, {
        method: 'PATCH',
        // An edit made elsewhere since the list was read is not lost.
        body: JSON.stringify({
          ...input,
          expectedUpdatedAt: editor.record.updatedAt,
        }),
      })
      setEditor(null)
      if (userId) invalidateSleep(userId)
      setOffset(0)
      setRevision((value) => value + 1)
      setNotice('保存しました。')
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '保存に失敗しました。')
    } finally {
      setBusy(false)
    }
  }
  async function add(input: SleepInput) {
    setBusy(true)
    setError('')
    setNotice('')
    try {
      await request<SleepRecord>('', {
        method: 'POST',
        body: JSON.stringify(input),
      })
      if (userId) invalidateSleep(userId)
      setAddedCount((value) => value + 1)
      setAdding(false)
      setOffset(0)
      setRevision((value) => value + 1)
      setNotice('記録しました。')
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : '記録できませんでした。',
      )
    } finally {
      setBusy(false)
    }
  }
  async function merge(night: SleepRecord, wake: SleepRecord) {
    setBusy(true)
    setError('')
    setNotice('')
    try {
      await mergeNight(night, wake)
      if (userId) invalidateSleep(userId)
      setRevision((value) => value + 1)
      setNotice('ひとつの記録にまとめました。')
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : 'まとめられませんでした。',
      )
    } finally {
      setBusy(false)
    }
  }
  return (
    <main className="mx-auto max-w-5xl px-5 py-8 sm:px-6 sm:py-12">
      <h1 className="text-3xl font-semibold">睡眠DB</h1>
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
              user={session.data.user.id}
              onChange={() => {
                setOffset(0)
                setRevision((value) => value + 1)
              }}
            />
          ) : (
            <Loading />
          )}
        </div>
      </section>
      {today && (
        <SleepAnalysis
          dayStartHour={today.settings.dayStartHour}
          revision={revision}
        />
      )}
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
      <div className="mt-8 flex gap-2">
        <Button
          variant="outline"
          disabled={loading || busy}
          onClick={() => setRevision((value) => value + 1)}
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
            onSave={(input) => void save(input)}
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
              onSave={(input) => void add(input)}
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
        {loading ? (
          <Loading className="mt-4" />
        ) : !records.length ? (
          <p className="mt-4 rounded-2xl border border-dashed p-8 text-center text-muted-foreground">
            {error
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
                  setError('')
                  setNotice('')
                }}
                // The list is newest first: the night before is next.
                onJoin={
                  oneNight(records[index + 1], record)
                    ? () => void merge(records[index + 1], record)
                    : undefined
                }
              />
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
const weekdays = ['日', '月', '火', '水', '木', '金', '土']
const when = (value: string) => {
  const date = new Date(value)
  return `${date.getMonth() + 1}/${date.getDate()}（${weekdays[date.getDay()]}）${timeValue(date)}`
}

/**
 * One sleep, its length first: it starts with おやすみ and ends with
 * おはよう. A sleep still going shows how long it has lasted so far.
 */
function SessionCard({
  record,
  latest,
  busy,
  onEdit,
  onJoin,
}: {
  record: SleepRecord
  latest: boolean
  busy: boolean
  onEdit: () => void
  onJoin?: () => void
}) {
  const { sleptAt, wokeAt } = record
  const sleeping =
    latest &&
    !!sleptAt &&
    !wokeAt &&
    Date.now() - Date.parse(sleptAt) < 24 * 3_600_000 &&
    Date.parse(sleptAt) <= Date.now()
  const headline =
    sleptAt && wokeAt
      ? hoursText((Date.parse(wokeAt) - Date.parse(sleptAt)) / 3_600_000)
      : sleeping
        ? `睡眠中・${hoursText((Date.now() - Date.parse(sleptAt)) / 3_600_000)}`
        : sleptAt
          ? 'おはようが未記録'
          : 'おやすみが未記録'
  const label = when((sleptAt ?? wokeAt)!)
  return (
    <article className="min-w-0 rounded-2xl border p-5">
      <p
        className={`text-2xl font-semibold tabular-nums ${
          sleptAt && wokeAt ? '' : 'text-muted-foreground'
        }`}
      >
        {headline}
      </p>
      <p className="mt-2 flex flex-wrap items-center gap-x-2 text-sm text-muted-foreground">
        <span>
          <span className="sr-only">おやすみ </span>
          {sleptAt ? <time dateTime={sleptAt}>{when(sleptAt)}</time> : '—'}
        </span>
        <span aria-hidden="true">→</span>
        <span>
          <span className="sr-only">おはよう </span>
          {wokeAt ? (
            <time dateTime={wokeAt}>{when(wokeAt)}</time>
          ) : sleeping ? (
            '睡眠中'
          ) : (
            '—'
          )}
        </span>
      </p>
      <div className="mt-4 flex flex-wrap gap-2">
        <Button
          variant="outline"
          disabled={busy}
          aria-label={`${label}の睡眠記録を編集`}
          onClick={onEdit}
        >
          編集
        </Button>
        {onJoin && (
          <Button variant="outline" disabled={busy} onClick={onJoin}>
            前の就寝とまとめる
          </Button>
        )}
      </div>
    </article>
  )
}
