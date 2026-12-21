import { PageLoading } from '#/components/loading'
import { StatusMessage } from '#/components/status-message'
import { AccountSleepSharing } from './account-sleep-sharing'
import { DayStartSelect } from './day-start-select'
import { SettingCheckbox } from '#/components/setting-checkbox'
import { SleepSharing } from './sleep-sharing'
import { useSleepSettings } from './use-sleep-settings'
import { FormAlert } from '#/components/form-alert'

/** `user`'s sleep settings, each saved as soon as it changes. */
export function SleepSettingsForm({ user }: { user: string }) {
  const { settings, busy, message, save } = useSleepSettings(user)

  if (!settings)
    return message ? (
      <FormAlert className="mt-6" message={message.text} />
    ) : (
      <PageLoading label="読み込んでいます…" />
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
        description="その日に一度も記録していないと、どのページを開いても上に「おはよう」「おやすみ」を出し、ほかは薄くなって押せなくなります。"
        disabled={busy}
        title="記録するまで、ほかの機能を使えなくする"
        onChange={(prompt) => void save({ ...settings, prompt })}
      />
      <SettingCheckbox
        checked={settings.bedtimeLock}
        description="「おやすみ」を押すと、「おはよう」を押すまでほかの機能を使えなくなります。寝る前についスマートフォンを見てしまうのを防ぎます。"
        disabled={busy}
        title="おやすみのあとは、おはようまで使えなくする"
        onChange={(bedtimeLock) => void save({ ...settings, bedtimeLock })}
      />
      <SleepSharing />
      <AccountSleepSharing />
      <p className="text-xs text-muted-foreground">
        これらの設定はあなたのアカウントだけに効き、ほかの人には影響しません。設定のページは、記録の前でもいつでも開けます。
      </p>
      <StatusMessage message={message} />
    </div>
  )
}
