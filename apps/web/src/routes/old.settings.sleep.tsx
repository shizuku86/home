import { createFileRoute } from '@tanstack/react-router'

import { BackLink } from '#/components/back-link'
import { NightSettingsForm } from '#/components/night-settings/night-settings-form'
import { SleepSettingsForm } from '#/components/sleep-settings/sleep-settings-form'
import { SpaceGate } from '#/components/space-gate'
import { authClient } from '#/lib/auth-client'
import { sleepRoute } from '#/lib/sleep/sleep-route'

import { textOf } from '#/lib/text/text'
import settingsText from '#/text/settings.gen'

const say = textOf(settingsText)
export const Route = createFileRoute('/old/settings/sleep')({
  component: SleepSettingsPage,
})

function SleepSettingsPage() {
  // The settings are kept with the encrypted sleep records: the page opens
  // them first, asking for the password when the keys are closed.
  return (
    <SpaceGate
      route={sleepRoute}
      title={say('settings-sleep.title')}
      opening={say('settings-sleep.opening')}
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
      <BackLink to="/old/settings">{say('back')}</BackLink>
      <h1 className="text-3xl font-semibold tracking-tight">
        {say('settings-sleep.title')}
      </h1>
      <SleepSettingsForm key={user} user={user} />
      <NightSettingsForm key={`night-${user}`} />
    </main>
  )
}
