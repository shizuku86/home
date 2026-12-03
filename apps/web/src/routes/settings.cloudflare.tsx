import { createFileRoute, Link } from '@tanstack/react-router'
import { useEffect, useState } from 'react'
import { Cloud, RefreshCw } from 'lucide-react'
import { PageLoading } from '#/components/loading'
import { BackLink } from '#/components/back-link'
import { Button } from '#/components/ui/button'
import { apiOrigin, authClient } from '#/lib/auth-client'

interface UsageMetric {
  id: string
  label: string
  limit: number
  remaining: number
  used: number
}

interface UsageResponse {
  generatedAt: string
  plan: 'free'
  resetAt: string
  metrics: UsageMetric[]
}

export const Route = createFileRoute('/settings/cloudflare')({
  component: CloudflareUsage,
})

function formatNumber(value: number) {
  return new Intl.NumberFormat('ja-JP').format(Math.round(value))
}

function CloudflareUsage() {
  const session = authClient.useSession()
  const [usage, setUsage] = useState<UsageResponse>()
  const [error, setError] = useState<string>()
  const [loading, setLoading] = useState(false)

  async function loadUsage() {
    setLoading(true)
    setError(undefined)
    try {
      const response = await fetch(`${apiOrigin}/api/v1/cloudflare/usage`, {
        credentials: 'include',
      })
      if (response.status === 503)
        throw new Error('Cloudflare APIトークンがまだ設定されていません。')
      if (response.status === 403)
        throw new Error('この画面は管理者だけが見られます。')
      if (!response.ok) throw new Error('利用状況を取得できませんでした。')
      setUsage((await response.json()) as UsageResponse)
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : '利用状況を取得できませんでした。',
      )
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (session.data) void loadUsage()
  }, [session.data])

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
    <main className="mx-auto max-w-3xl px-6 py-12">
      <BackLink to="/settings">設定へ戻る</BackLink>
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            <Cloud className="size-4" /> Cloudflare
          </p>
          <h1 className="mt-1 text-3xl font-semibold tracking-tight">
            無料枠の利用状況
          </h1>
        </div>
        <Button variant="outline" onClick={loadUsage} disabled={loading}>
          <RefreshCw className={loading ? 'animate-spin' : ''} /> 更新
        </Button>
      </div>

      <div className="mt-8 rounded-xl border bg-muted/40 p-4 text-sm">
        Workers
        Freeプランでは、上限到達後に従量課金されるのではなく、その日の利用が制限されます。
      </div>

      {error && (
        <div className="mt-5 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          {error}
        </div>
      )}

      <div className="mt-5 grid gap-4">
        {usage?.metrics.map((metric) => {
          const percentage = Math.min(100, (metric.used / metric.limit) * 100)
          const tone =
            percentage >= 95
              ? 'bg-red-600'
              : percentage >= 80
                ? 'bg-amber-500'
                : 'bg-primary'
          return (
            <section className="rounded-2xl border p-5" key={metric.id}>
              <div className="flex items-baseline justify-between gap-4">
                <h2 className="font-semibold">{metric.label}</h2>
                <span className="text-sm font-medium">
                  残り {formatNumber(metric.remaining)}
                </span>
              </div>
              <div className="mt-4 h-2 overflow-hidden rounded-full bg-muted">
                <div
                  className={`h-full rounded-full transition-all ${tone}`}
                  style={{ width: `${percentage}%` }}
                />
              </div>
              <div className="mt-2 flex justify-between text-xs text-muted-foreground">
                <span>{percentage.toFixed(2)}% 使用</span>
                <span>
                  {formatNumber(metric.used)} / {formatNumber(metric.limit)}
                </span>
              </div>
            </section>
          )
        })}
      </div>

      {usage && (
        <div className="mt-5 space-y-1 text-xs text-muted-foreground">
          <p>
            リセット：
            {new Date(usage.resetAt).toLocaleString('ja-JP', {
              dateStyle: 'medium',
              timeStyle: 'short',
            })}
          </p>
          <p>Analytics APIの集計には遅延が生じる場合があります。</p>
        </div>
      )}
    </main>
  )
}
