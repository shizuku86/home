import { createFileRoute } from '@tanstack/react-router'

import { BackLink } from '#/components/back-link'
import { ChoresEditor } from '#/components/cleaning/chores-editor'
import { useCleaning } from '#/components/cleaning/use-cleaning'
import { Loading } from '#/components/loading'
import { RecordMessages } from '#/components/records/record-messages'
import { SpaceGate } from '#/components/space-gate'
import { sleepRoute } from '#/lib/sleep/sleep-route'

import { textOf } from '#/lib/text/text'
import settingsText from '#/text/settings.gen'

const say = textOf(settingsText)
export const Route = createFileRoute('/old/settings/cleaning')({
  component: GatedCleaningSettings,
})

function GatedCleaningSettings() {
  return (
    <SpaceGate
      route={sleepRoute}
      title={say('settings-cleaning.title')}
      opening={say('settings-cleaning.opening')}
    >
      <CleaningSettings />
    </SpaceGate>
  )
}

function CleaningSettings() {
  const cleaning = useCleaning()
  const { records, busy } = cleaning
  return (
    <main className="mx-auto max-w-xl px-6 py-12">
      <BackLink to="/old/cleaning">
        {say('settings-cleaning.back-link')}
      </BackLink>
      <h1 className="text-3xl font-semibold tracking-tight">
        {say('settings-cleaning.h1')}
      </h1>
      <p className="mt-2 text-sm text-muted-foreground">
        {say('settings-cleaning.p')}
      </p>
      <RecordMessages error={cleaning.error} notice={cleaning.notice} />
      {records ? (
        <ChoresEditor
          // A save reads the chores again: the draft starts from them.
          key={JSON.stringify(records.chores)}
          busy={busy}
          chores={records.chores}
          onSave={(chores) =>
            cleaning.change((engine) => engine.saveChores(chores), {
              done: say('settings-cleaning.done'),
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
