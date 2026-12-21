import { PageLoading } from '#/components/loading'
import { StatusMessage } from '#/components/status-message'
import { AccountSleepSharing } from './account-sleep-sharing'
import { DayStartSelect } from './day-start-select'
import { SettingCheckbox } from '#/components/setting-checkbox'
import { SleepSharing } from './sleep-sharing'
import { useSleepSettings } from './use-sleep-settings'
import { FormAlert } from '#/components/form-alert'

import { textOf } from '#/lib/text/text'
import sleepSettingsText from '#/text/sleep-settings.gen'

const say = textOf(sleepSettingsText)
/** `user`'s sleep settings, each saved as soon as it changes. */
export function SleepSettingsForm({ user }: { user: string }) {
  const { settings, busy, message, save } = useSleepSettings(user)

  if (!settings)
    return message ? (
      <FormAlert className="mt-6" message={message.text} />
    ) : (
      <PageLoading label={say('sleep-sharing.p')} />
    )

  return (
    <div className="mt-8 grid gap-6">
      <DayStartSelect
        disabled={busy}
        value={settings.dayStartHour}
        onChange={(dayStartHour) => void save({ ...settings, dayStartHour })}
      />
      <SettingCheckbox
        checked={settings.prompt}
        description={say('sleep-settings-form.description')}
        disabled={busy}
        title={say('sleep-settings-form.title')}
        onChange={(prompt) => void save({ ...settings, prompt })}
      />
      <SettingCheckbox
        checked={settings.bedtimeLock}
        description={say('sleep-settings-form.description-2')}
        disabled={busy}
        title={say('sleep-settings-form.title-2')}
        onChange={(bedtimeLock) => void save({ ...settings, bedtimeLock })}
      />
      <SleepSharing />
      <AccountSleepSharing />
      <p className="text-xs text-muted-foreground">
        {say('sleep-settings-form.p')}
      </p>
      <StatusMessage message={message} />
    </div>
  )
}
