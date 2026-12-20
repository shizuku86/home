import { createFileRoute } from '@tanstack/react-router'

import { BackLink } from '#/components/back-link'
import { ChoresEditor } from '#/components/cleaning/chores-editor'
import { useCleaning } from '#/components/cleaning/use-cleaning'
import { Loading } from '#/components/loading'
import { RecordMessages } from '#/components/records/record-messages'
import { SpaceGate } from '#/components/space-gate'
import { sleepRoute } from '#/lib/sleep/sleep-route'

export const Route = createFileRoute('/settings/cleaning')({
  component: GatedCleaningSettings,
})

function GatedCleaningSettings() {
  return (
    <SpaceGate route={sleepRoute} title="掃除" opening="掃除を開いています…">
      <CleaningSettings />
    </SpaceGate>
  )
}

function CleaningSettings() {
  const cleaning = useCleaning()
  const { records, busy } = cleaning
  return (
    <main className="mx-auto max-w-xl px-6 py-12">
      <BackLink to="/cleaning">掃除へ戻る</BackLink>
      <h1 className="text-3xl font-semibold tracking-tight">掃除の項目</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        毎日チェックする掃除や洗濯の項目と、その順番です。外した項目のこれまでのチェックは、表に出なくなります。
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
              done: '項目を保存しました。',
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
