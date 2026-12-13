import { useState } from 'react'
import { Pencil, Plus, Trash2 } from 'lucide-react'

import { AlarmDialog } from '#/components/clock/alarm-dialog'
import { SoundNotice } from '#/components/clock/sound-notice'
import { WakeAlarmDialog } from '#/components/clock/wake-alarm-dialog'
import { WakeAlarmRow } from '#/components/clock/wake-alarm-row'
import { ConfirmDialog } from '#/components/confirm-dialog'
import { StatusMessage } from '#/components/status-message'
import type { Notice } from '#/components/status-message'
import { Button } from '#/components/ui/button'
import { nextDate, nextRing } from '#/lib/clock/alarm'
import { appBridge } from '#/lib/app-bridge'
import type { Alarm } from '#/lib/clock/alarm'
import { changeById } from '#/lib/clock/clock-data'
import type { ClockData } from '#/lib/clock/clock-data'
import { useClockData } from '#/lib/clock/use-clock-data'
import { useNow } from '#/lib/clock/use-now'

const dayNames = ['日', '月', '火', '水', '木', '金', '土']
const when = new Intl.DateTimeFormat('ja-JP', {
  month: 'numeric',
  day: 'numeric',
  weekday: 'short',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
})

function repeatText(alarm: Alarm) {
  if (alarm.days.length === 7) return '毎日'
  if (alarm.days.length === 0) return alarm.date ? `${alarm.date}のみ` : '1回'
  return alarm.days.map((day) => dayNames[day]).join('・')
}

/**
 * The alarms: the wake alarm first, then each alarm turned on or off,
 * changed or deleted, and adding one.
 */
export function AlarmPanel() {
  const { clock, change } = useClockData()
  const now = useNow('second')
  const [editing, setEditing] = useState<{ alarm?: Alarm } | null>(null)
  const [editingWake, setEditingWake] = useState(false)
  const [deleting, setDeleting] = useState<Alarm>()
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string>()
  const [message, setMessage] = useState<Notice>()
  const [canNotify, setCanNotify] = useState(
    () =>
      // The Windows app tells with its own notifications.
      appBridge() !== undefined ||
      typeof Notification === 'undefined' ||
      Notification.permission !== 'default',
  )

  async function save(
    step: Parameters<typeof change>[0],
    done: () => void,
    text: string,
  ) {
    setSaving(true)
    setError(undefined)
    try {
      await change(step)
      done()
      setMessage({ text })
    } catch {
      setError('保存できませんでした。通信を確かめてください。')
    } finally {
      setSaving(false)
    }
  }

  /** A change made at once, as a checkbox is pressed. */
  const changeNow = (step: (data: ClockData) => ClockData | undefined) => {
    setMessage(undefined)
    change(step).catch(() =>
      setMessage({
        error: true,
        text: '変えられませんでした。通信を確かめてください。',
      }),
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

  return (
    <section aria-label="アラーム" className="grid gap-4 py-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-medium">アラーム</h2>
        <Button onClick={() => setEditing({})}>
          <Plus /> アラームを追加
        </Button>
      </div>
      <StatusMessage message={message} />
      <WakeAlarmRow
        alarm={clock.wakeAlarm}
        onEdit={() => setEditingWake(true)}
        onTurn={turnWake}
      />
      {clock.alarms.length === 0 ? (
        <p className="text-sm text-muted-foreground">アラームはありません。</p>
      ) : (
        <ul className="grid gap-2">
          {[...clock.alarms]
            .sort((a, b) => a.time.localeCompare(b.time))
            .map((alarm) => {
              const next = nextRing(alarm, now)
              const label = `${alarm.time}${alarm.name ? ` ${alarm.name}` : ''}`
              return (
                <li
                  aria-label={label}
                  className="flex flex-wrap items-center gap-3 rounded-lg border px-4 py-3"
                  key={alarm.id}
                >
                  <label className="inline-flex items-center gap-2 text-sm">
                    <input
                      checked={alarm.on}
                      className="size-4"
                      type="checkbox"
                      onChange={(event) => turn(alarm, event.target.checked)}
                    />
                    <span className="sr-only">{label}を</span>鳴らす
                  </label>
                  <span className="text-2xl tabular-nums">{alarm.time}</span>
                  <span className="min-w-0 flex-1 text-sm">
                    <span className="block truncate">{alarm.name}</span>
                    <span className="block text-xs text-muted-foreground">
                      {repeatText(alarm)}
                      {next !== undefined && (
                        <span className="ml-3">次は {when.format(next)}</span>
                      )}
                    </span>
                  </span>
                  <Button
                    aria-label={`${label}を変える`}
                    size="icon"
                    variant="outline"
                    onClick={() => setEditing({ alarm })}
                  >
                    <Pencil />
                  </Button>
                  <Button
                    aria-label={`${label}を削除`}
                    size="icon"
                    variant="outline"
                    onClick={() => setDeleting(alarm)}
                  >
                    <Trash2 />
                  </Button>
                </li>
              )
            })}
        </ul>
      )}
      <SoundNotice shown={clock.alarms.some((alarm) => alarm.on)} />
      {!canNotify && (
        <p className="text-sm">
          <Button
            size="sm"
            variant="outline"
            onClick={() =>
              void Notification.requestPermission().then(() =>
                setCanNotify(true),
              )
            }
          >
            通知も出す
          </Button>
          <span className="ml-2 text-xs text-muted-foreground">
            鳴るときに、ブラウザの通知も出します。
          </span>
        </p>
      )}
      <p className="text-xs text-muted-foreground">
        アラームはどの端末でも同じで、このページ（または home
        のどこか）を開いている端末で鳴ります。ブラウザは裏のタブの処理を遅らせることがあるので、時刻どおりに鳴るとは限りません。
      </p>
      {editing && (
        <AlarmDialog
          alarm={editing.alarm}
          error={error}
          saving={saving}
          onClose={() => {
            setEditing(null)
            setError(undefined)
          }}
          onSave={(alarm) =>
            void save(
              (data) =>
                editing.alarm
                  ? (() => {
                      const alarms = changeById(
                        data.alarms,
                        alarm.id,
                        () => alarm,
                      )
                      return alarms && { ...data, alarms }
                    })()
                  : { ...data, alarms: [...data.alarms, alarm] },
              () => setEditing(null),
              `${alarm.time}のアラームを保存しました。`,
            )
          }
        />
      )}
      {editingWake && (
        <WakeAlarmDialog
          alarm={clock.wakeAlarm}
          error={error}
          saving={saving}
          onClose={() => {
            setEditingWake(false)
            setError(undefined)
          }}
          onSave={(wakeAlarm) =>
            void save(
              (data) => ({ ...data, wakeAlarm }),
              () => setEditingWake(false),
              '起床アラームを保存しました。',
            )
          }
        />
      )}
      <ConfirmDialog
        confirmLabel="削除"
        error={error}
        open={!!deleting}
        title="アラームを削除しますか？"
        working={saving}
        workingLabel="削除中…"
        onClose={() => {
          setDeleting(undefined)
          setError(undefined)
        }}
        onConfirm={() => {
          const target = deleting
          if (!target) return
          void save(
            (data) => {
              const alarms = changeById(data.alarms, target.id, () => null)
              return alarms && { ...data, alarms }
            },
            () => setDeleting(undefined),
            `${target.time}のアラームを削除しました。`,
          )
        }}
      >
        <p>
          {deleting?.time}
          {deleting?.name && `（${deleting.name}）`}
          のアラームを削除します。どの端末でも鳴らなくなります。
        </p>
      </ConfirmDialog>
    </section>
  )
}
