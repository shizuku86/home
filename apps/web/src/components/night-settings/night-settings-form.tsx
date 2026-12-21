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

import { textOf } from '#/lib/text/text'
import nightSettingsText from '#/text/night-settings.gen'

const say = textOf(nightSettingsText)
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
        {say('night-settings-form.h2')}
      </h2>
      <p className="text-sm text-muted-foreground">
        {say('night-settings-form.p')}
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
        <PageLoading label={say('night-settings-form.label')} />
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
        <legend className="mb-2 text-sm font-medium">
          {say('night-settings-form.legend')}
        </legend>
        {dayNames().map((name, index) => (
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
          {say('night-settings-form.p-2')}
        </p>
      </fieldset>
      <MinutesField
        description={say('night-settings-form.description')}
        disabled={busy}
        label={say('night-settings-form.label-2')}
        max={nightLimits.grace.max}
        min={nightLimits.grace.min}
        value={draft.graceMinutes}
        onChange={(graceMinutes) => change({ graceMinutes })}
      />
      <MinutesField
        description={say('night-settings-form.description-2')}
        disabled={busy}
        label={say('night-settings-form.label-3')}
        max={nightLimits.wait.max}
        min={nightLimits.wait.min}
        value={draft.waitMinutes}
        onChange={(waitMinutes) => change({ waitMinutes })}
      />
      <MinutesField
        description={say('night-settings-form.description-3')}
        disabled={busy}
        label={say('night-settings-form.label-4')}
        max={nightLimits.unlock.max}
        min={nightLimits.unlock.min}
        value={draft.unlockMinutes}
        onChange={(unlockMinutes) => change({ unlockMinutes })}
      />
      <label className="grid gap-1 text-sm font-medium">
        {say('night-settings-form.label-5')}
        <textarea
          className={`${inputClassName} h-auto min-h-20 py-2`}
          disabled={busy}
          maxLength={nightLimits.phrase.max * 2}
          value={draft.phrase}
          onChange={(event) => change({ phrase: event.target.value })}
        />
        <span className="text-xs font-normal text-muted-foreground">
          {say('night-settings-form.span', {
            min: nightLimits.phrase.min,
            max: nightLimits.phrase.max,
          })}
        </span>
      </label>
      <p className="text-xs text-muted-foreground">
        {say('night-settings-form.p-3')}
      </p>
      <div>
        <Button disabled={busy} type="submit">
          {busy
            ? say('night-settings-form.button')
            : say('night-settings-form.button-2')}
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
