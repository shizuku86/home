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

import { textOf } from '#/lib/text/text'
import healthText from '#/text/health.gen'

const say = textOf(healthText)
export const Route = createFileRoute('/old/health/weight')({
  component: GatedWeight,
})

function GatedWeight() {
  return (
    <SpaceGate
      route={sleepRoute}
      title={say('health-weight.title')}
      opening={say('health-weight.opening')}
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
      <h1 className="text-3xl font-semibold">{say('health-weight.title')}</h1>
      <section
        aria-label={say('health-sleep.aria-label')}
        className="mt-6 rounded-2xl border p-5"
      >
        <p className="mb-4 text-sm text-muted-foreground">
          {say('health-weight.p')}
        </p>
        {records ? (
          <WeightForm
            busy={busy}
            records={records}
            onSave={(day, kg) =>
              weights.change((w) => w.record({ day, kg }), {
                done: say('health-weight.done', { kgText: kgText(kg) }),
                failed: say('health-weight.failed'),
              })
            }
          />
        ) : (
          <Loading />
        )}
      </section>
      <RecordMessages error={weights.error} notice={weights.notice} />
      {records && <WeightAnalysis records={records} />}
      <section className="mt-8" aria-label={say('health-weight.h2')}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-xl font-semibold">{say('health-weight.h2')}</h2>
          <Button
            variant="outline"
            disabled={busy}
            onClick={() => void weights.reload()}
          >
            {say('health-sleep.button')}
          </Button>
        </div>
        {records ? (
          <WeightList
            busy={busy}
            records={records}
            onDelete={(record) =>
              weights.change((w) => w.remove(record), {
                done: say('health-sleep.done-5'),
                failed: say('health-sleep.failed-3'),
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
