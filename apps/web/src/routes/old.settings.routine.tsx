import { createFileRoute } from '@tanstack/react-router'

import { BackLink } from '#/components/back-link'
import { Loading } from '#/components/loading'
import { RecordMessages } from '#/components/records/record-messages'
import { RoutineStepsEditor } from '#/components/routine/routine-steps-editor'
import { useRoutine } from '#/components/routine/use-routine'
import { SpaceGate } from '#/components/space-gate'
import { sleepRoute } from '#/lib/sleep/sleep-route'

import { textOf } from '#/lib/text/text'
import settingsText from '#/text/settings.gen'

const say = textOf(settingsText)
export const Route = createFileRoute('/old/settings/routine')({
  component: GatedRoutineSettings,
})

function GatedRoutineSettings() {
  return (
    <SpaceGate
      route={sleepRoute}
      title={say('settings-routine.title')}
      opening={say('settings-routine.opening')}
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
      <BackLink to="/old/routine">{say('settings-routine.back-link')}</BackLink>
      <h1 className="text-3xl font-semibold tracking-tight">
        {say('settings-routine.h1')}
      </h1>
      <p className="mt-2 text-sm text-muted-foreground">
        {say('settings-routine.p')}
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
              done: say('settings-routine.done'),
              failed: say('settings-cleaning.failed'),
            })
          }
        />
      ) : (
        <Loading className="mt-6" />
      )}
    </main>
  )
}
