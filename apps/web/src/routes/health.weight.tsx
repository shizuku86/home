import { createFileRoute } from '@tanstack/react-router'

import { Loading } from '#/components/loading'
import { RecordMessages } from '#/components/records/record-messages'
import { SpaceGate } from '#/components/space-gate'
import { Button } from '#/components/ui/button'
import { useWeights } from '#/components/weight/use-weights'
import { WeightAnalysis } from '#/components/weight/weight-analysis'
import { WeightForm } from '#/components/weight/weight-form'
import { WeightList } from '#/components/weight/weight-list'
import { sleepRoute } from '#/lib/sleep/sleep-route'
import { kgText } from '#/lib/weight/weight-values'

export const Route = createFileRoute('/health/weight')({
  component: GatedWeight,
})

function GatedWeight() {
  return (
    <SpaceGate
      route={sleepRoute}
      title="体重"
      opening="体重の記録を開いています…"
    >
      <Weight />
    </SpaceGate>
  )
}

function Weight() {
  const weights = useWeights()
  const { records, busy } = weights
  return (
    <main className="mx-auto max-w-5xl px-5 py-8 sm:px-6 sm:py-12">
      <h1 className="text-3xl font-semibold">体重</h1>
      <section aria-label="記録する" className="mt-6 rounded-2xl border p-5">
        <p className="mb-4 text-sm text-muted-foreground">
          一日にひとつ記録します。同じ日をもう一度記録すると書き換わります。
        </p>
        {records ? (
          <WeightForm
            busy={busy}
            records={records}
            onSave={(day, kg) =>
              weights.change((w) => w.record({ day, kg }), {
                done: `${kgText(kg)} を記録しました。`,
                failed: '記録できませんでした。もう一度お試しください。',
              })
            }
          />
        ) : (
          <Loading />
        )}
      </section>
      <RecordMessages error={weights.error} notice={weights.notice} />
      {records && <WeightAnalysis records={records} />}
      <section className="mt-8" aria-label="体重の記録">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-xl font-semibold">体重の記録</h2>
          <Button
            variant="outline"
            disabled={busy}
            onClick={() => void weights.reload()}
          >
            一覧を更新
          </Button>
        </div>
        {records ? (
          <WeightList
            busy={busy}
            records={records}
            onDelete={(record) =>
              weights.change((w) => w.remove(record), {
                done: '削除しました。',
                failed: '削除できませんでした。',
              })
            }
          />
        ) : (
          <Loading className="mt-4" />
        )}
      </section>
    </main>
  )
}
