import { useState } from 'react'

import { inputClassName } from '#/components/auth-card'
import { PageLoading } from '#/components/loading'
import { StatusMessage } from '#/components/status-message'
import type { Notice } from '#/components/status-message'
import { Button } from '#/components/ui/button'
import { draftOf, settingsOfDraft } from '#/lib/night-settings/night-draft'
import type { NightDraft } from '#/lib/night-settings/night-draft'
import {
  dayNames,
  nightLimits,
  withDay,
} from '#/lib/night-settings/night-settings'
import type { NightSettings } from '#/lib/night-settings/night-settings'
import { MinutesField } from './minutes-field'
import { NightDayRow } from './night-day-row'
import { useNightSettings } from './use-night-settings'

/**
 * The night restriction of the Windows app (docs/windows-app-design.md 9):
 * each day's times and the emergency unlock, saved with the sleep records
 * and taken by every PC with the app.
 */
export function NightSettingsForm() {
  const { settings, busy, message, onThisPc, save } = useNightSettings()

  return (
    <section className="mt-12 grid gap-4" aria-labelledby="night-settings">
      <h2 id="night-settings" className="text-xl font-semibold">
        PCの夜の制限
      </h2>
      <p className="text-sm text-muted-foreground">
        Windows
        のアプリを入れたPCは、寝る時刻（と猶予）を過ぎると画面を覆い、起きる時刻まで「おはよう」を押せなくなります。制限する曜日を選ぶまでは、どの夜も制限しません。
      </p>
      {settings ? (
        <Fields
          busy={busy}
          message={message}
          onThisPc={onThisPc}
          settings={settings}
          onSave={save}
        />
      ) : message ? (
        <StatusMessage message={message} />
      ) : (
        <PageLoading label="読み込んでいます…" />
      )}
    </section>
  )
}

function Fields({
  settings,
  busy,
  message,
  onThisPc,
  onSave,
}: {
  settings: NightSettings
  busy: boolean
  message: Notice | undefined
  onThisPc: Notice | undefined
  onSave: (settings: NightSettings) => Promise<void>
}) {
  const [draft, setDraft] = useState<NightDraft>(() => draftOf(settings))
  const [problem, setProblem] = useState<string>()
  const change = (next: Partial<NightDraft>) => {
    setDraft({ ...draft, ...next })
    setProblem(undefined)
  }

  function submit(event: React.FormEvent) {
    event.preventDefault()
    const checked = settingsOfDraft(draft)
    if ('problem' in checked) {
      setProblem(checked.problem)
      return
    }
    void onSave(checked.settings)
  }

  return (
    <form className="grid gap-6" noValidate onSubmit={submit}>
      <fieldset className="grid gap-3">
        <legend className="mb-2 text-sm font-medium">制限する曜日と時刻</legend>
        {dayNames.map((name, index) => (
          <NightDayRow
            key={name}
            day={draft.days[index]}
            disabled={busy}
            name={name}
            onChange={(day) =>
              change({
                days: withDay(draft.days, index, day),
              })
            }
          />
        ))}
        <p className="text-xs text-muted-foreground">
          夜はその晩の曜日の時刻を使います。寝る時刻が12時より前なら、日付をまたいだ深夜とみなします（金曜日の1:00は土曜日の1:00）。
        </p>
      </fieldset>
      <MinutesField
        description="寝る時刻からこの分数がたつと、制限が始まります。"
        disabled={busy}
        label="猶予"
        max={nightLimits.grace.max}
        min={nightLimits.grace.min}
        value={draft.graceMinutes}
        onChange={(graceMinutes) => change({ graceMinutes })}
      />
      <MinutesField
        description="緊急解除を申し込んでから、使えるようになるまでの時間です。"
        disabled={busy}
        label="緊急解除の待ち時間"
        max={nightLimits.wait.max}
        min={nightLimits.wait.min}
        value={draft.waitMinutes}
        onChange={(waitMinutes) => change({ waitMinutes })}
      />
      <MinutesField
        description="緊急解除のあと、この時間がたつと制限に戻ります。"
        disabled={busy}
        label="緊急解除で使える時間"
        max={nightLimits.unlock.max}
        min={nightLimits.unlock.min}
        value={draft.unlockMinutes}
        onChange={(unlockMinutes) => change({ unlockMinutes })}
      />
      <label className="grid gap-1 text-sm font-medium">
        緊急解除の文
        <textarea
          className={`${inputClassName} h-auto min-h-20 py-2`}
          disabled={busy}
          maxLength={nightLimits.phrase.max * 2}
          value={draft.phrase}
          onChange={(event) => change({ phrase: event.target.value })}
        />
        <span className="text-xs font-normal text-muted-foreground">
          緊急解除では、この文をそのまま入力します（{nightLimits.phrase.min}〜
          {nightLimits.phrase.max} 文字）。
        </span>
      </label>
      <p className="text-xs text-muted-foreground">
        制限を緩める変更（寝る時刻を遅くする、起きる時刻を早くする、制限する曜日を減らす、待ち時間を短くする、使える時間を長くする、文を短くする）は、PCが受け取ってから24時間後に効きます。寝る直前に時刻をずらして逃げられないようにするためです。強める変更はすぐ効きます。
      </p>
      <div>
        <Button disabled={busy} type="submit">
          {busy ? '保存中…' : '保存する'}
        </Button>
      </div>
      <StatusMessage
        message={problem ? { error: true, text: problem } : message}
      />
      <span data-testid="night-on-this-pc">
        <StatusMessage message={onThisPc} />
      </span>
    </form>
  )
}
