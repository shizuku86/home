import { createFileRoute, Link } from '@tanstack/react-router'
import { useEffect, useState } from 'react'
import { Loading, PageLoading } from '#/components/loading'
import { inputClassName } from '#/components/auth-card'
import { Button } from '#/components/ui/button'
import { SleepButtons } from '#/components/sleep-buttons'
import { authClient } from '#/lib/auth-client'
import { SleepAnalysis } from '#/components/sleep-analysis'
import {
  dateValue,
  invalidateSleep,
  mergeNight,
  oneNight,
  joinDateTime,
  recordedToday,
  sleepRequest,
  timeValue,
  useSleepToday,
} from '#/lib/sleep'
import type { SleepInput, SleepRecord } from '#/lib/sleep'

export const Route = createFileRoute('/sleep')({ component: Sleep })
const request = sleepRequest
const display = (value: string | null) =>
  value ? new Date(value).toLocaleString('ja-JP') : '未記録'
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
  useEffect(() => {
    setRecords([])
    setEditor(null)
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
  }, [userId, offset, revision])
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
  if (owner !== userId) return <PageLoading />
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
            : '起きたら「おはよう」、寝るときに「おやすみ」を押してください。'}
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
        <SleepForm
          key={editor.record.id}
          record={editor.record}
          busy={busy}
          onCancel={() => setEditor(null)}
          onSave={(input) => void save(input)}
        />
      )}
      <section className="mt-8" aria-label="睡眠記録">
        <h2 className="text-xl font-semibold">睡眠記録一覧</h2>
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
              <article
                key={record.id}
                className="min-w-0 rounded-2xl border p-5"
              >
                <p>
                  寝た時間：
                  {record.sleptAt ? (
                    <time dateTime={record.sleptAt}>
                      {display(record.sleptAt)}
                    </time>
                  ) : (
                    '未記録'
                  )}
                </p>
                <p className="mt-2">
                  起きた時間：
                  {record.wokeAt ? (
                    <time dateTime={record.wokeAt}>
                      {display(record.wokeAt)}
                    </time>
                  ) : (
                    '未記録'
                  )}
                </p>
                <Button
                  variant="outline"
                  className="mt-4"
                  disabled={busy}
                  aria-label={`${display(record.sleptAt ?? record.wokeAt)}の睡眠記録を編集`}
                  onClick={() => {
                    setEditor({ record })
                    setError('')
                    setNotice('')
                  }}
                >
                  編集
                </Button>
                {/* The list is newest first: the night before is next. */}
                {oneNight(records[index + 1], record) && (
                  <Button
                    variant="outline"
                    className="mt-4 ml-2"
                    disabled={busy}
                    onClick={() => void merge(records[index + 1], record)}
                  >
                    前の就寝とまとめる
                  </Button>
                )}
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
/** One time of a record: the time, and its day apart from it. */
function MomentFields({
  label,
  name,
  value,
}: {
  label: string
  name: string
  value: string | null
}) {
  const given = value ? new Date(value) : undefined
  return (
    <fieldset className="grid gap-2">
      <legend className="mb-1.5 text-sm font-medium">{label}</legend>
      <div className="flex flex-wrap gap-2">
        <input
          aria-label={`${label}の時刻`}
          className={`${inputClassName} w-32`}
          defaultValue={given ? timeValue(given) : ''}
          name={`${name}Time`}
          type="time"
        />
        <input
          aria-label={`${label}の日付`}
          className={`${inputClassName} w-40`}
          defaultValue={dateValue(given ?? new Date())}
          name={`${name}Date`}
          type="date"
        />
      </div>
    </fieldset>
  )
}

function SleepForm({
  record,
  busy,
  onCancel,
  onSave,
}: {
  record: SleepRecord
  busy: boolean
  onCancel: () => void
  onSave: (input: SleepInput) => void
}) {
  const [error, setError] = useState('')
  return (
    <form
      className="mt-6 rounded-2xl border p-5"
      onSubmit={(event) => {
        event.preventDefault()
        const data = new FormData(event.currentTarget)
        const moment = (name: string) => {
          const time = String(data.get(`${name}Time`) ?? '')
          if (!time) return null
          return joinDateTime(String(data.get(`${name}Date`) ?? ''), time)
        }
        const slept = moment('sleptAt'),
          woke = moment('wokeAt')
        if (slept === undefined || woke === undefined) {
          setError('日付を入力してください。')
          return
        }
        if (!slept && !woke) {
          setError('寝た時刻か起きた時刻のどちらかを入力してください。')
          return
        }
        if (slept && woke && woke <= slept) {
          setError('起きた時刻は寝た時刻より後にしてください。')
          return
        }
        setError('')
        onSave({
          sleptAt: slept?.toISOString() ?? null,
          wokeAt: woke?.toISOString() ?? null,
        })
      }}
    >
      <h2 className="mb-4 text-lg font-semibold">記録を編集</h2>
      <p className="mb-4 text-xs text-muted-foreground">
        時刻を空にすると、その時刻は未記録になります。
      </p>
      <fieldset disabled={busy} className="grid gap-4 sm:grid-cols-2">
        <MomentFields label="寝た" name="sleptAt" value={record.sleptAt} />
        <MomentFields label="起きた" name="wokeAt" value={record.wokeAt} />
      </fieldset>
      {error && (
        <p role="alert" className="mt-3 text-sm text-red-800">
          {error}
        </p>
      )}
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
