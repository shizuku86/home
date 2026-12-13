import { createFileRoute } from '@tanstack/react-router'

import { BackLink } from '#/components/back-link'
import { NightSettingsForm } from '#/components/night-settings/night-settings-form'
import { SleepSettingsForm } from '#/components/sleep-settings/sleep-settings-form'
import { SpaceGate } from '#/components/space-gate'
import { authClient } from '#/lib/auth-client'
import { sleepRoute } from '#/lib/sleep/sleep-route'

export const Route = createFileRoute('/settings/sleep')({
  component: SleepSettingsPage,
})

function SleepSettingsPage() {
  // The settings are kept with the encrypted sleep records: the page opens
  // them first, asking for the password when the keys are closed.
  return (
    <SpaceGate
      route={sleepRoute}
      title="睡眠"
      opening="睡眠の記録を開いています…"
    >
      <Settings />
    </SpaceGate>
  )
}

function Settings() {
  const user = authClient.useSession().data?.user.id
  if (!user) return null
  return (
    <main className="mx-auto max-w-xl px-6 py-12">
      <BackLink to="/settings">設定へ戻る</BackLink>
      <h1 className="text-3xl font-semibold tracking-tight">睡眠</h1>
      <SleepSettingsForm key={user} user={user} />
      <NightSettingsForm key={`night-${user}`} />
    </main>
  )
}
