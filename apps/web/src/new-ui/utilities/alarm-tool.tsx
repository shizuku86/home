import { useState } from 'react'
import { Pencil, Plus, Trash2 } from 'lucide-react'

import { appBridge } from '#/lib/app-bridge'
import { nextDate, nextRing } from '#/lib/clock/alarm'
import type { Alarm } from '#/lib/clock/alarm'
import { changeById } from '#/lib/clock/clock-data'
import type { ClockData } from '#/lib/clock/clock-data'
import { useClockData } from '#/lib/clock/use-clock-data'
import { useNow } from '#/lib/clock/use-now'
import { wakeAlarmText } from '#/lib/clock/wake-alarm'
import { currentLanguage } from '#/lib/text/language'
import { weekdayNames } from '#/lib/text/weekday-names'
import { cn } from '#/lib/utils'
import { NewButton } from '../new-button'
import {
  AlarmDeleteDialog,
  AlarmFormDialog,
  WakeAlarmDialog,
} from './alarm-dialogs'
import {
  ClockKeys,
  MissedNotice,
  SilentNotice,
  smallButton,
} from './clock-parts'

import { textOf } from '#/lib/text/text'
import clockText from '#/text/clock.gen'
import newUtilitiesText from '#/text/new-utilities.gen'

const say = textOf(newUtilitiesText)
const sayClock = textOf(clockText)

const iconButton =
  'flex size-9 shrink-0 items-center justify-center rounded-full text-n-muted hover:bg-n-surface hover:text-n-ink focus-visible:outline-2 focus-visible:outline-n-accent'
const turnBox = 'size-4 accent-n-accent'

function repeatText(alarm: Alarm) {
  if (alarm.days.length === 7) return sayClock('alarm-panel.message')
  if (alarm.days.length === 0)
    return alarm.date
      ? sayClock('alarm-panel.message-2', { date: alarm.date })
      : sayClock('alarm-panel.message-3')
  return alarm.days
    .map((day) => weekdayNames()[day])
    .join(sayClock('alarm-panel.join'))
}

/**
 * The alarms, the same ones as the old clock page's (docs/clock-design.md
 * 3.2), kept with the person's keys.
 */
export function AlarmTool() {
  return (
    <ClockKeys name={say('alarm')} opening={say('alarm.opening')}>
      <Alarms />
    </ClockKeys>
  )
}

type Editing =
  | { kind: 'alarm'; alarm?: Alarm }
  | { kind: 'wake' }
  | { kind: 'delete'; alarm: Alarm }

function Alarms() {
  const { clock, change } = useClockData()
  const now = useNow('second')
  const [editing, setEditing] = useState<Editing>()
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string>()
  const [notice, setNotice] = useState<{ text: string; failed?: boolean }>()
  const [canNotify, setCanNotify] = useState(
    () =>
      // The Windows app tells with its own notifications.
      appBridge() !== undefined ||
      typeof Notification === 'undefined' ||
      Notification.permission !== 'default',
  )
  const next = new Intl.DateTimeFormat(currentLanguage(), {
    month: 'numeric',
    day: 'numeric',
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  })

  const close = () => {
    if (saving) return
    setEditing(undefined)
    setError(undefined)
  }
  async function save(
    step: (data: ClockData) => ClockData | undefined,
    text: string,
  ) {
    setSaving(true)
    setError(undefined)
    try {
      await change(step)
      setEditing(undefined)
      setNotice({ text })
    } catch {
      setError(sayClock('alarm-panel.set-error'))
    } finally {
      setSaving(false)
    }
  }
  /** A change made at once, as a checkbox is pressed. */
  const changeNow = (step: (data: ClockData) => ClockData | undefined) => {
    setNotice(undefined)
    change(step).catch(() =>
      setNotice({ text: sayClock('alarm-panel.text'), failed: true }),
    )
  }
  const turnWake = (on: boolean) =>
    changeNow((data) => ({
      ...data,
      wakeAlarm: {
        ...data.wakeAlarm,
        on,
        // Turned on, it rings from now on.
        since: on ? Date.now() : data.wakeAlarm.since,
      },
    }))
  const turn = (alarm: Alarm, on: boolean) =>
    changeNow((data) => {
      const alarms = changeById(data.alarms, alarm.id, (kept) => ({
        ...kept,
        on,
        // Turned on again, a one-time alarm rings at its next time.
        ...(on && kept.days.length === 0
          ? { date: nextDate(kept.time, new Date()), since: Date.now() }
          : on
            ? { since: Date.now() }
            : {}),
      }))
      return alarms && { ...data, alarms }
    })

  const alarms = [...clock.alarms].sort((a, b) => a.time.localeCompare(b.time))
  return (
    <div className="px-4">
      <MissedNotice />
      <div className="flex items-center justify-between gap-3 py-4">
        <p
          role="status"
          className={cn(
            'min-w-0 text-n-sm',
            notice?.failed ? 'text-n-danger' : 'text-n-muted',
          )}
        >
          {notice?.text}
        </p>
        <NewButton
          className={cn(smallButton, 'shrink-0')}
          onClick={() => setEditing({ kind: 'alarm' })}
        >
          <Plus aria-hidden="true" className="mr-1 size-4" />
          {sayClock('alarm-dialog.title-2')}
        </NewButton>
      </div>
      <div
        role="group"
        aria-label={sayClock('wake-alarm-row.span-2')}
        className="flex items-center gap-3 border-y border-n-line py-4"
      >
        <label className="flex shrink-0 items-center gap-2 text-n-sm">
          <input
            type="checkbox"
            checked={clock.wakeAlarm.on}
            onChange={(event) => turnWake(event.target.checked)}
            className={turnBox}
          />
          <span className="sr-only">{sayClock('wake-alarm-row.span')}</span>
          {sayClock('wake-alarm-row.label')}
        </label>
        <div className="min-w-0 flex-1">
          <p className="font-bold">{sayClock('wake-alarm-row.span-2')}</p>
          <p className="text-n-sm">{wakeAlarmText(clock.wakeAlarm)}</p>
          <p className="text-n-xs text-n-muted">
            {sayClock('wake-alarm-row.span-3')}
          </p>
        </div>
        <button
          type="button"
          aria-label={sayClock('wake-alarm-dialog.title')}
          onClick={() => setEditing({ kind: 'wake' })}
          className={iconButton}
        >
          <Pencil aria-hidden="true" className="size-4" />
        </button>
      </div>
      {alarms.length === 0 ? (
        <p className="py-6 text-center text-n-muted">
          {sayClock('alarm-panel.p')}
        </p>
      ) : (
        <ul>
          {alarms.map((alarm) => {
            const at = nextRing(alarm, now)
            const label = `${alarm.time}${alarm.name ? ` ${alarm.name}` : ''}`
            return (
              <li
                key={alarm.id}
                aria-label={label}
                className="flex items-center gap-3 border-b border-n-line py-4"
              >
                <label className="flex shrink-0 items-center gap-2 text-n-sm">
                  <input
                    type="checkbox"
                    checked={alarm.on}
                    onChange={(event) => turn(alarm, event.target.checked)}
                    className={turnBox}
                  />
                  <span className="sr-only">
                    {label}
                    {sayClock('alarm-panel.span')}
                  </span>
                  {sayClock('wake-alarm-row.label')}
                </label>
                <div
                  className={cn('min-w-0 flex-1', !alarm.on && 'text-n-muted')}
                >
                  <p className="flex items-baseline gap-3">
                    <span className="text-n-3xl leading-none font-bold tabular-nums">
                      {alarm.time}
                    </span>
                    <span className="truncate">{alarm.name}</span>
                  </p>
                  <p className="mt-1 text-n-xs text-n-muted">
                    {repeatText(alarm)}
                    {at !== undefined && (
                      <span className="ml-3">
                        {sayClock('alarm-panel.span-2', {
                          format: next.format(at),
                        })}
                      </span>
                    )}
                  </p>
                </div>
                <button
                  type="button"
                  aria-label={sayClock('alarm-panel.aria-label', { label })}
                  onClick={() => setEditing({ kind: 'alarm', alarm })}
                  className={iconButton}
                >
                  <Pencil aria-hidden="true" className="size-4" />
                </button>
                <button
                  type="button"
                  aria-label={sayClock('alarm-panel.aria-label-2', { label })}
                  onClick={() => setEditing({ kind: 'delete', alarm })}
                  className={cn(iconButton, 'hover:text-n-danger')}
                >
                  <Trash2 aria-hidden="true" className="size-4" />
                </button>
              </li>
            )
          })}
        </ul>
      )}
      {!canNotify && (
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <NewButton
            look="secondary"
            className={smallButton}
            onClick={() =>
              void Notification.requestPermission().then(() =>
                setCanNotify(true),
              )
            }
          >
            {sayClock('alarm-panel.button')}
          </NewButton>
          <span className="text-n-xs text-n-muted">
            {sayClock('alarm-panel.span-3')}
          </span>
        </div>
      )}
      <p className="mt-4 text-n-xs leading-[1.7] text-n-muted">
        {sayClock('alarm-panel.p-2')}
      </p>
      <SilentNotice shown={clock.alarms.some((alarm) => alarm.on)} />
      {editing?.kind === 'alarm' && (
        <AlarmFormDialog
          alarm={editing.alarm}
          saving={saving}
          error={error}
          onClose={close}
          onSave={(alarm) => {
            const changing = editing.alarm
            void save(
              (data) => {
                if (!changing)
                  return { ...data, alarms: [...data.alarms, alarm] }
                const kept = changeById(data.alarms, alarm.id, () => alarm)
                return kept && { ...data, alarms: kept }
              },
              sayClock('alarm-panel.save', { time: alarm.time }),
            )
          }}
        />
      )}
      {editing?.kind === 'wake' && (
        <WakeAlarmDialog
          alarm={clock.wakeAlarm}
          saving={saving}
          error={error}
          onClose={close}
          onSave={(wakeAlarm) =>
            void save(
              (data) => ({ ...data, wakeAlarm }),
              sayClock('alarm-panel.save-2'),
            )
          }
        />
      )}
      {editing?.kind === 'delete' && (
        <AlarmDeleteDialog
          alarm={editing.alarm}
          saving={saving}
          error={error}
          onClose={close}
          onDelete={() => {
            const target = editing.alarm
            void save(
              (data) => {
                const kept = changeById(data.alarms, target.id, () => null)
                return kept && { ...data, alarms: kept }
              },
              sayClock('alarm-panel.save-3', { time: target.time }),
            )
          }}
        />
      )}
    </div>
  )
}
