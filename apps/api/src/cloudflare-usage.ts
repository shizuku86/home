import { textIn } from '../../shared/text-of'
import type { AuthBindings } from './auth'
import usageText from './text/usage.gen'

const say = textIn(usageText)

const WORKERS_DAILY_REQUEST_LIMIT = 100_000
const D1_DAILY_ROWS_READ_LIMIT = 5_000_000
const D1_DAILY_ROWS_WRITTEN_LIMIT = 100_000

interface AnalyticsResponse {
  data?: {
    viewer?: {
      accounts?: Array<{
        d1AnalyticsAdaptiveGroups?: Array<{
          sum?: { rowsRead?: number; rowsWritten?: number }
        }>
        workersInvocationsAdaptive?: Array<{
          sum?: { requests?: number }
        }>
      }>
    }
  }
  errors?: Array<{ message: string }>
}

export interface UsageMetric {
  id: 'workers-requests' | 'd1-rows-read' | 'd1-rows-written'
  label: string
  limit: number
  period: 'day'
  remaining: number
  used: number
}

function sum(values: Array<number | undefined>) {
  return values.reduce<number>((total, value) => total + (value ?? 0), 0)
}

export async function getCloudflareUsage(env: AuthBindings) {
  if (!env.CLOUDFLARE_API_TOKEN || !env.CLOUDFLARE_ACCOUNT_ID) {
    throw new Error('CLOUDFLARE_ANALYTICS_NOT_CONFIGURED')
  }

  const now = new Date()
  const start = new Date(now)
  start.setUTCHours(0, 0, 0, 0)
  const end = new Date(start)
  end.setUTCDate(end.getUTCDate() + 1)

  const query = `
    query Usage($accountTag: string, $datetimeStart: string, $datetimeEnd: string, $dateStart: Date, $dateEnd: Date, $databaseId: string) {
      viewer {
        accounts(filter: { accountTag: $accountTag }) {
          workersInvocationsAdaptive(
            limit: 10000
            filter: { datetime_geq: $datetimeStart, datetime_lt: $datetimeEnd }
          ) { sum { requests } }
          d1AnalyticsAdaptiveGroups(
            limit: 10000
            filter: { date_geq: $dateStart, date_leq: $dateEnd, databaseId: $databaseId }
          ) { sum { rowsRead rowsWritten } }
        }
      }
    }
  `

  const response = await fetch('https://api.cloudflare.com/client/v4/graphql', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${env.CLOUDFLARE_API_TOKEN}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      query,
      variables: {
        accountTag: env.CLOUDFLARE_ACCOUNT_ID,
        databaseId: env.CLOUDFLARE_D1_DATABASE_ID,
        dateStart: start.toISOString().slice(0, 10),
        dateEnd: start.toISOString().slice(0, 10),
        datetimeStart: start.toISOString(),
        datetimeEnd: end.toISOString(),
      },
    }),
  })

  if (!response.ok) throw new Error('CLOUDFLARE_ANALYTICS_REQUEST_FAILED')
  const body: AnalyticsResponse = await response.json()
  if (body.errors?.length) throw new Error(body.errors[0]?.message)

  const account = body.data?.viewer?.accounts?.[0]
  const workerRequests = sum(
    account?.workersInvocationsAdaptive?.map((row) => row.sum?.requests) ?? [],
  )
  const d1RowsRead = sum(
    account?.d1AnalyticsAdaptiveGroups?.map((row) => row.sum?.rowsRead) ?? [],
  )
  const d1RowsWritten = sum(
    account?.d1AnalyticsAdaptiveGroups?.map((row) => row.sum?.rowsWritten) ??
      [],
  )

  const metric = (
    id: UsageMetric['id'],
    label: string,
    used: number,
    limit: number,
  ): UsageMetric => ({
    id,
    label,
    limit,
    period: 'day',
    remaining: Math.max(0, limit - used),
    used,
  })

  return {
    generatedAt: now.toISOString(),
    plan: 'free' as const,
    resetAt: end.toISOString(),
    metrics: [
      metric(
        'workers-requests',
        say('workers-requests'),
        workerRequests,
        WORKERS_DAILY_REQUEST_LIMIT,
      ),
      metric(
        'd1-rows-read',
        say('d1-rows-read'),
        d1RowsRead,
        D1_DAILY_ROWS_READ_LIMIT,
      ),
      metric(
        'd1-rows-written',
        say('d1-rows-written'),
        d1RowsWritten,
        D1_DAILY_ROWS_WRITTEN_LIMIT,
      ),
    ],
  }
}
