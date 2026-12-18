import { createFileRoute } from '@tanstack/react-router'

import { BackLink } from '#/components/back-link'
import { Loading } from '#/components/loading'
import { RecordMessages } from '#/components/records/record-messages'
import { RoutineStepsEditor } from '#/components/routine/routine-steps-editor'
import { useRoutine } from '#/components/routine/use-routine'
import { SpaceGate } from '#/components/space-gate'
import { sleepRoute } from '#/lib/sleep/sleep-route'

export const Route = createFileRoute('/settings/routine')({
  component: GatedRoutineSettings,
})

function GatedRoutineSettings() {
  return (
    <SpaceGate
      route={sleepRoute}
      title="朝の習慣"
      opening="朝の習慣を開いています…"
    >
      <RoutineSettings />
    </SpaceGate>
  )
}

function RoutineSettings() {
  const routine = useRoutine()
  const { records, busy } = routine
  return (
    <main className="mx-auto max-w-xl px-6 py-12">
      <BackLink to="/routine">朝の習慣へ戻る</BackLink>
      <h1 className="text-3xl font-semibold tracking-tight">朝の習慣の手順</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        毎朝の手順と、その順番です。おはようと体重は、記録すると済みます。
      </p>
      <RecordMessages error={routine.error} notice={routine.notice} />
      {records ? (
        <RoutineStepsEditor
          // A save reads the steps again: the draft starts from them.
          key={JSON.stringify(records.steps)}
          busy={busy}
          steps={records.steps}
          onSave={(steps) =>
            routine.change((engine) => engine.routine.saveSteps(steps), {
              done: '手順を保存しました。',
              failed: '保存できませんでした。もう一度お試しください。',
            })
          }
        />
      ) : (
        <Loading className="mt-6" />
      )}
    </main>
  )
}
