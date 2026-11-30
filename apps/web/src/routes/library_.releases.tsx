import { createFileRoute, Link } from '@tanstack/react-router'
import { useCallback, useEffect, useState } from 'react'
import { BellRing, BookOpen, Plus, RefreshCw, X } from 'lucide-react'

import { Loading, PageLoading } from '#/components/loading'
import { BackLink } from '#/components/back-link'
import { inputClassName } from '#/components/auth-card'
import { Button } from '#/components/ui/button'
import { SegmentedControl } from '#/components/ui/segmented-control'
import { apiOrigin, authClient } from '#/lib/auth-client'

type WatchKind = 'series' | 'author' | 'keyword'

interface Release {
  id: string
  isbn13: string
  title: string
  authors: string | null
  publisher: string | null
  publishedDate: string | null
  coverImageUrl: string | null
  status: 'new' | 'seen' | 'dismissed'
  watch: { id: string; kind: WatchKind; query: string } | null
}

interface Watch {
  id: string
  kind: WatchKind
  query: string
  origin: 'auto' | 'manual'
  enabled: boolean
  lastCheckedAt: string | null
}

const kindLabels: Record<WatchKind, string> = {
  series: 'シリーズ',
  author: '著者',
  keyword: 'キーワード',
}

export const Route = createFileRoute('/library_/releases')({
  component: Releases,
})

const options = { credentials: 'include' as const }
const jsonOptions = (method: string, body?: unknown) => ({
  ...options,
  method,
  headers: { 'Content-Type': 'application/json' },
  body: body === undefined ? undefined : JSON.stringify(body),
})

/** Upcoming dates read as 発売予定, the rest as 発売. */
function releaseDateLabel(date: string | null) {
  if (!date) return '発売日未定'
  const today = new Date().toISOString().slice(0, 10)
  return date > today ? `${date} 発売予定` : `${date} 発売`
}

function Releases() {
  const session = authClient.useSession()
  const [releases, setReleases] = useState<Release[]>()
  const [watches, setWatches] = useState<Watch[]>([])
  const [showAll, setShowAll] = useState(false)
  const [checking, setChecking] = useState(false)
  const [newKind, setNewKind] = useState<WatchKind>('author')
  const [newQuery, setNewQuery] = useState('')
  const [error, setError] = useState<string>()
  const [notice, setNotice] = useState<string>()

  const load = useCallback(async () => {
    const [releaseResponse, watchResponse] = await Promise.all([
      fetch(
        `${apiOrigin}/api/v1/releases?status=${showAll ? 'all' : 'new'}`,
        options,
      ),
      fetch(`${apiOrigin}/api/v1/releases/watches`, options),
    ])
    if (!releaseResponse.ok || !watchResponse.ok)
      throw new Error('新刊情報を取得できませんでした。')
    const body = (await releaseResponse.json()) as { items: Release[] }
    setReleases(body.items)
    setWatches((await watchResponse.json()) as Watch[])
  }, [showAll])

  useEffect(() => {
    if (session.data)
      void load().catch((cause: unknown) =>
        setError(
          cause instanceof Error ? cause.message : '取得に失敗しました。',
        ),
      )
  }, [load, session.data])

  async function run(action: () => Promise<Response>, done?: string) {
    setError(undefined)
    setNotice(undefined)
    try {
      const response = await action()
      if (!response.ok) throw new Error('更新できませんでした。')
      if (done) setNotice(done)
      await load()
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : '更新できませんでした。',
      )
    }
  }

  async function checkNow() {
    setChecking(true)
    setError(undefined)
    setNotice(undefined)
    try {
      const response = await fetch(
        `${apiOrigin}/api/v1/releases/check`,
        jsonOptions('POST'),
      )
      if (response.status === 429) {
        const limit = (await response.json()) as {
          error: 'cooldown' | 'exhausted' | 'busy'
          retryAfterSeconds: number
        }
        setNotice(
          limit.error === 'cooldown'
            ? `確認は10分に1回までです。あと${Math.ceil(limit.retryAfterSeconds / 60)}分ほどお待ちください。`
            : limit.error === 'exhausted'
              ? '今日の確認回数の上限に達しました。明日の朝に自動で確認します。'
              : '別の確認が実行中です。少し待ってからもう一度お試しください。',
        )
        return
      }
      if (!response.ok) throw new Error('確認できませんでした。')
      const result = (await response.json()) as {
        added: number
        enabled: boolean
      }
      setNotice(
        !result.enabled
          ? '新刊の確認には Google Books の API キーが必要です。'
          : result.added > 0
            ? `${result.added}件の新刊が見つかりました。`
            : '新しい新刊は見つかりませんでした。',
      )
      await load()
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : '確認できませんでした。',
      )
    } finally {
      setChecking(false)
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

  return (
    <main className="mx-auto max-w-5xl px-5 py-8 sm:px-6 sm:py-12">
      <BackLink to="/library">蔵書へ戻る</BackLink>
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            <BellRing className="size-4" /> Releases
          </p>
          <h1 className="mt-1 text-3xl font-semibold tracking-tight">新刊</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            蔵書のシリーズや著者から、新刊・発売予定の本を毎朝探します。
          </p>
        </div>
        <Button onClick={() => void checkNow()} disabled={checking}>
          <RefreshCw className={checking ? 'animate-spin' : undefined} />
          {checking ? '確認中…' : '今すぐ確認'}
        </Button>
      </header>

      {error && (
        <p className="mt-4 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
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

      <section aria-labelledby="releases-heading" className="mt-8">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="releases-heading" className="text-lg font-semibold">
            {showAll ? '見つかった新刊' : '未読の新刊'}
          </h2>
          <div className="flex gap-2">
            {!showAll && releases && releases.length > 0 && (
              <Button
                size="sm"
                variant="outline"
                onClick={() =>
                  void run(() =>
                    fetch(
                      `${apiOrigin}/api/v1/releases/seen`,
                      jsonOptions('POST'),
                    ),
                  )
                }
              >
                すべて既読にする
              </Button>
            )}
            <SegmentedControl
              label="表示"
              options={[
                { value: 'unread', label: '未読だけ' },
                { value: 'all', label: '既読も含める' },
              ]}
              value={showAll ? 'all' : 'unread'}
              onChange={(value) => setShowAll(value === 'all')}
            />
          </div>
        </div>
        {!releases ? (
          <Loading className="mt-4" />
        ) : releases.length === 0 ? (
          <div className="mt-4 rounded-2xl border border-dashed p-10 text-center text-sm text-muted-foreground">
            {showAll
              ? 'まだ新刊は見つかっていません。'
              : '未読の新刊はありません。'}
          </div>
        ) : (
          <ul className="mt-4 grid gap-4 sm:grid-cols-2">
            {releases.map((release) => (
              <li
                key={release.id}
                className="flex gap-4 rounded-2xl border p-4"
                aria-label={release.title}
              >
                <div className="h-28 w-20 shrink-0 overflow-hidden rounded-md bg-muted">
                  {release.coverImageUrl ? (
                    <img
                      className="h-full w-full object-cover"
                      src={release.coverImageUrl}
                      alt=""
                      loading="lazy"
                      referrerPolicy="no-referrer"
                    />
                  ) : (
                    <BookOpen className="m-auto h-full size-7 text-muted-foreground" />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <h3 className="font-semibold leading-snug">
                    {release.title}
                  </h3>
                  <p className="mt-1 truncate text-sm text-muted-foreground">
                    {release.authors ?? '著者不明'}
                    {release.publisher ? ` · ${release.publisher}` : ''}
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {releaseDateLabel(release.publishedDate)}
                    {release.watch &&
                      ` · ${kindLabels[release.watch.kind]}「${release.watch.query}」`}
                  </p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <a
                      className="inline-flex h-8 items-center rounded-md border px-3 text-xs font-medium hover:bg-muted"
                      href={`https://www.amazon.co.jp/s?k=${release.isbn13}`}
                      target="_blank"
                      rel="noreferrer"
                    >
                      Amazonで見る
                    </a>
                    {release.status === 'new' && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() =>
                          void run(() =>
                            fetch(
                              `${apiOrigin}/api/v1/releases/items/${release.id}`,
                              jsonOptions('PATCH', { status: 'seen' }),
                            ),
                          )
                        }
                      >
                        既読
                      </Button>
                    )}
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        void run(() =>
                          fetch(
                            `${apiOrigin}/api/v1/releases/items/${release.id}`,
                            jsonOptions('PATCH', { status: 'dismissed' }),
                          ),
                        )
                      }
                    >
                      興味なし
                    </Button>
                    {release.watch && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() =>
                          void run(
                            () =>
                              fetch(
                                `${apiOrigin}/api/v1/releases/watches/${release.watch!.id}`,
                                jsonOptions('PATCH', { enabled: false }),
                              ),
                            `${kindLabels[release.watch!.kind]}「${release.watch!.query}」を追わないようにしました。`,
                          )
                        }
                      >
                        この{kindLabels[release.watch.kind]}を追わない
                      </Button>
                    )}
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="watches-heading" className="mt-12">
        <h2 id="watches-heading" className="text-lg font-semibold">
          見張っているもの
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">
          漫画はシリーズ、小説・ライトノベル・ノンフィクションは著者を、蔵書から自動で追加します。技術書などはキーワードを追加してください。
        </p>
        <form
          className="mt-4 flex flex-col gap-2 sm:flex-row"
          onSubmit={(event) => {
            event.preventDefault()
            if (!newQuery.trim()) return
            void run(
              () =>
                fetch(
                  `${apiOrigin}/api/v1/releases/watches`,
                  jsonOptions('POST', { kind: newKind, query: newQuery }),
                ),
              `${kindLabels[newKind]}「${newQuery.trim()}」を追加しました。`,
            ).then(() => setNewQuery(''))
          }}
        >
          <select
            aria-label="追加する種類"
            className={`${inputClassName} sm:w-36`}
            value={newKind}
            onChange={(event) => setNewKind(event.target.value as WatchKind)}
          >
            <option value="author">著者</option>
            <option value="series">シリーズ</option>
            <option value="keyword">キーワード</option>
          </select>
          <input
            aria-label="追加する名前"
            className={inputClassName}
            placeholder="例: 知念実希人、TypeScript"
            value={newQuery}
            onChange={(event) => setNewQuery(event.target.value)}
          />
          <Button type="submit" disabled={!newQuery.trim()}>
            <Plus /> 追加
          </Button>
        </form>
        {watches.length === 0 ? (
          <p className="mt-4 text-sm text-muted-foreground">
            まだありません。漫画や小説を蔵書に登録すると自動で追加されます。
          </p>
        ) : (
          <ul className="mt-4 divide-y rounded-2xl border">
            {watches.map((watch) => (
              <li
                key={watch.id}
                className="flex flex-wrap items-center gap-3 px-4 py-3"
              >
                <span className="inline-flex rounded-full bg-muted px-2 py-0.5 text-xs font-medium">
                  {kindLabels[watch.kind]}
                </span>
                <span
                  className={
                    watch.enabled
                      ? 'min-w-[10rem] flex-1 break-words'
                      : 'min-w-[10rem] flex-1 break-words text-muted-foreground line-through'
                  }
                >
                  {watch.query}
                </span>
                <span className="text-xs text-muted-foreground">
                  {watch.origin === 'auto' ? '蔵書から' : '手動'}
                </span>
                <label className="flex items-center gap-1.5 text-sm">
                  <input
                    type="checkbox"
                    checked={watch.enabled}
                    onChange={(event) =>
                      void run(() =>
                        fetch(
                          `${apiOrigin}/api/v1/releases/watches/${watch.id}`,
                          jsonOptions('PATCH', {
                            enabled: event.target.checked,
                          }),
                        ),
                      )
                    }
                  />
                  通知する
                </label>
                {watch.origin === 'manual' && (
                  <Button
                    aria-label={`${watch.query}を削除`}
                    size="icon"
                    variant="outline"
                    onClick={() =>
                      void run(() =>
                        fetch(
                          `${apiOrigin}/api/v1/releases/watches/${watch.id}`,
                          { ...options, method: 'DELETE' },
                        ),
                      )
                    }
                  >
                    <X />
                  </Button>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </main>
  )
}
