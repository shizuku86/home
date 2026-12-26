import { useId, useState } from 'react'

import { chimeSoundLabels, chimeSounds, nextDate } from '#/lib/clock/alarm'
import type { Alarm, ChimeSound } from '#/lib/clock/alarm'
import { prepareChime } from '#/lib/clock/chime'
import { minutesBeforeChoices } from '#/lib/clock/wake-alarm'
import type { WakeAlarm } from '#/lib/clock/wake-alarm'
import { weekdayNames } from '#/lib/text/weekday-names'
import { cn } from '#/lib/utils'
import { NewButton } from '../new-button'
import { NewDialog } from '../new-dialog'
import { newFieldLook } from '../new-field-look'
import { smallButton } from './clock-parts'

import { textOf } from '#/lib/text/text'
import clockText from '#/text/clock.gen'
import newUtilitiesText from '#/text/new-utilities.gen'

const sayClock = textOf(clockText)
const say = textOf(newUtilitiesText)
const snoozes = [1, 3, 5, 10, 15, 30]
const label = 'flex flex-col gap-1 text-n-sm font-bold'

function SaveButton({ form, saving, disabled }: SaveProps) {
  return (
    <NewButton
      type="submit"
      form={form}
      disabled={saving || disabled}
      className={smallButton}
    >
      {saving
        ? sayClock('alarm-dialog.button')
        : sayClock('alarm-dialog.button-2')}
    </NewButton>
  )
}
interface SaveProps {
  form: string
  saving: boolean
  disabled?: boolean
}

function Failed({ error }: { error?: string }) {
  if (!error) return null
  return (
    <p role="alert" className="text-n-sm text-n-danger">
      {error}
    </p>
  )
}

/** The sound and the snooze of an alarm or the wake alarm. */
function ChimeChoices({
  sound,
  snoozeMinutes,
  onSound,
  onSnooze,
}: {
  sound: ChimeSound
  snoozeMinutes: number
  onSound: (sound: ChimeSound) => void
  onSnooze: (minutes: number) => void
}) {
  return (
    <div className="flex flex-wrap gap-4">
      <label className={label}>
        {sayClock('chime-fields.label')}
        <select
          value={sound}
          onChange={(event) => onSound(event.target.value as ChimeSound)}
          className={cn(newFieldLook, 'w-40 font-normal')}
        >
          {chimeSounds.map((option) => (
            <option key={option} value={option}>
              {chimeSoundLabels[option]}
            </option>
          ))}
        </select>
      </label>
      <label className={label}>
        {sayClock('chime-fields.label-2')}
        <select
          value={snoozeMinutes}
          onChange={(event) => onSnooze(Number(event.target.value))}
          className={cn(newFieldLook, 'w-28 font-normal')}
        >
          {snoozes.map((minutes) => (
            <option key={minutes} value={minutes}>
              {sayClock('chime-fields.option', { minutes })}
            </option>
          ))}
        </select>
      </label>
    </div>
  )
}

/** A new alarm, or one to change: what it is to become. */
export function AlarmFormDialog({
  alarm,
  saving,
  error,
  onSave,
  onClose,
}: {
  /** Undefined for a new one. */
  alarm: Alarm | undefined
  saving: boolean
  error?: string
  onSave: (alarm: Alarm) => void
  onClose: () => void
}) {
  const form = useId()
  const [time, setTime] = useState(alarm?.time ?? '07:00')
  const [days, setDays] = useState(alarm?.days ?? [])
  const [name, setName] = useState(alarm?.name ?? '')
  const [sound, setSound] = useState<ChimeSound>(alarm?.sound ?? 'bell')
  const [snoozeMinutes, setSnooze] = useState(alarm?.snoozeMinutes ?? 5)
  return (
    <NewDialog
      title={
        alarm
          ? sayClock('alarm-dialog.title')
          : sayClock('alarm-dialog.title-2')
      }
      closable={!saving}
      onClose={onClose}
      footer={
        <SaveButton
          form={form}
          saving={saving}
          disabled={!/^\d\d:\d\d$/.test(time)}
        />
      }
    >
      <form
        id={form}
        className="flex flex-col gap-5"
        onSubmit={(event) => {
          event.preventDefault()
          // Saving is a press, which lets the page sound at the time.
          prepareChime()
          const now = new Date()
          onSave({
            id: alarm?.id ?? crypto.randomUUID(),
            time,
            days: [...days].sort(),
            date: days.length ? null : nextDate(time, now),
            name: name.trim(),
            sound,
            snoozeMinutes,
            on: true,
            since: now.getTime(),
          })
        }}
      >
        <label className={label}>
          {sayClock('alarm-dialog.label')}
          <input
            type="time"
            required
            value={time}
            onChange={(event) => setTime(event.target.value)}
            className={cn(newFieldLook, 'w-36 text-n-xl font-normal')}
          />
        </label>
        <fieldset>
          <legend className="text-n-sm font-bold">
            {sayClock('alarm-dialog.legend')}
          </legend>
          <div className="mt-2 flex flex-wrap gap-2">
            {weekdayNames().map((dayName, day) => {
              const chosen = days.includes(day)
              return (
                <label
                  key={day}
                  className={cn(
                    'inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full border px-3 text-n-sm has-focus-visible:outline-2 has-focus-visible:outline-n-accent',
                    chosen
                      ? 'border-n-ink bg-n-ink text-n-bg'
                      : 'border-n-line hover:bg-n-surface',
                  )}
                >
                  <input
                    type="checkbox"
                    checked={chosen}
                    onChange={(event) =>
                      setDays(
                        event.target.checked
                          ? [...days, day]
                          : days.filter((kept) => kept !== day),
                      )
                    }
                    className="sr-only"
                  />
                  {chosen && <span aria-hidden="true">✓</span>}
                  {dayName}
                </label>
              )
            })}
          </div>
          <p className="mt-2 text-n-xs text-n-muted">
            {sayClock('alarm-dialog.p')}
          </p>
        </fieldset>
        <label className={label}>
          {sayClock('alarm-dialog.label-2')}
          <input
            value={name}
            onChange={(event) => setName(event.target.value)}
            className={cn(newFieldLook, 'w-full font-normal')}
          />
        </label>
        <ChimeChoices
          sound={sound}
          snoozeMinutes={snoozeMinutes}
          onSound={setSound}
          onSnooze={setSnooze}
        />
        <Failed error={error} />
      </form>
    </NewDialog>
  )
}

/** Changes the wake alarm: when before the wake time, its sound, its snooze. */
export function WakeAlarmDialog({
  alarm,
  saving,
  error,
  onSave,
  onClose,
}: {
  alarm: WakeAlarm
  saving: boolean
  error?: string
  onSave: (alarm: WakeAlarm) => void
  onClose: () => void
}) {
  const form = useId()
  const [minutesBefore, setMinutesBefore] = useState(alarm.minutesBefore)
  const [sound, setSound] = useState<ChimeSound>(alarm.sound)
  const [snoozeMinutes, setSnooze] = useState(alarm.snoozeMinutes)
  const choices = minutesBeforeChoices.some((m) => m === alarm.minutesBefore)
    ? minutesBeforeChoices
    : [...minutesBeforeChoices, alarm.minutesBefore].sort((a, b) => a - b)
  return (
    <NewDialog
      title={sayClock('wake-alarm-dialog.title')}
      closable={!saving}
      onClose={onClose}
      footer={<SaveButton form={form} saving={saving} />}
    >
      <form
        id={form}
        className="flex flex-col gap-5"
        onSubmit={(event) => {
          event.preventDefault()
          prepareChime()
          onSave({
            on: true,
            minutesBefore,
            sound,
            snoozeMinutes,
            since: Date.now(),
          })
        }}
      >
        <label className={label}>
          {sayClock('wake-alarm-dialog.label')}
          <select
            value={minutesBefore}
            onChange={(event) => setMinutesBefore(Number(event.target.value))}
            className={cn(newFieldLook, 'w-52 font-normal')}
          >
            {choices.map((minutes) => (
              <option key={minutes} value={minutes}>
                {minutes === 0
                  ? sayClock('wake-alarm-dialog.option')
                  : sayClock('wake-alarm-dialog.option-2', { minutes })}
              </option>
            ))}
          </select>
        </label>
        <p className="text-n-xs leading-[1.7] text-n-muted">
          {sayClock('wake-alarm-dialog.p')}
        </p>
        <ChimeChoices
          sound={sound}
          snoozeMinutes={snoozeMinutes}
          onSound={setSound}
          onSnooze={setSnooze}
        />
        <Failed error={error} />
      </form>
    </NewDialog>
  )
}

/** Deleting an alarm, asked first. */
export function AlarmDeleteDialog({
  alarm,
  saving,
  error,
  onDelete,
  onClose,
}: {
  alarm: Alarm
  saving: boolean
  error?: string
  onDelete: () => void
  onClose: () => void
}) {
  return (
    <NewDialog
      title={sayClock('alarm-panel.title')}
      closable={!saving}
      onClose={onClose}
      footer={
        <NewButton
          disabled={saving}
          onClick={onDelete}
          className={cn(
            smallButton,
            'bg-n-danger text-white hover:bg-n-danger hover:opacity-85',
          )}
        >
          {saving ? sayClock('alarm-panel.working-label') : say('alarm.delete')}
        </NewButton>
      }
    >
      <p className="leading-[1.6]">
        {alarm.time}
        {alarm.name && sayClock('alarm-panel.p-3', { name: alarm.name })}
        {sayClock('alarm-panel.p-4')}
      </p>
      <div className="mt-3">
        <Failed error={error} />
      </div>
    </NewDialog>
  )
}
