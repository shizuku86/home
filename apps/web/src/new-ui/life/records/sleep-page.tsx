import { useEffect, useState } from 'react'
import { Plus, Trash2 } from 'lucide-react'

import { authClient } from '#/lib/auth-client'
import type { ListPage } from '#/lib/sealed-records/list-page'
import { timeValue } from '#/lib/sleep/moment-input'
import { hoursText } from '#/lib/sleep/nights'
import { mergeNight, oneNight } from '#/lib/sleep/one-night'
import { sleepCall } from '#/lib/sleep/sleep-route'
import { invalidateSleep, useSleepToday } from '#/lib/sleep/sleep-today'
import type { SleepInput, SleepRecord } from '#/lib/sleep/sleep-types'
import { weekdayNames } from '#/lib/text/weekday-names'
import {
  lastRecordOffset,
  recordPageSize,
  useRecordList,
} from '#/lib/use-record-list'
import { cn } from '#/lib/utils'
import { newButtonLook } from '../../new-button-look'
import { NewDialog } from '../../new-dialog'
import { NewSleepAnalysis } from './sleep-analysis'
import { SleepDialog } from './sleep-dialog'

import { textOf } from '#/lib/text/text'
import newLifeRecordsText from '#/text/new-life-records.gen'

const say = textOf(newLifeRecordsText)

const readSleep = (page: ListPage): Promise<SleepRecord[]> =>
  sleepCall((engine) => engine.sleeps.list(page))

const when = (value: string) => {
  const date = new Date(value)
  return say('sleep.when', {
    month: date.getMonth() + 1,
    day: date.getDate(),
    weekday: weekdayNames()[date.getDay()],
    time: timeValue(date),
  })
}

/** The window open: a sleep's form (a new one without `record`), or asking before deleting one. */
type SleepWindow =
  | { kind: 'form'; record?: SleepRecord }
  | { kind: 'delete'; record: SleepRecord }

/**
 * 睡眠 (試作, docs/new-ui.md): every sleep, the newest first, each with
 * its length, おやすみ → おはよう and whether it was a nap; added and
 * edited in a window, deleted after asking, and a night split in two
 * joined into one.
 */
export function SleepPage() {
  const userId = authClient.useSession().data?.user.id
  const list = useRecordList({ owner: userId, read: readSleep })
  const today = useSleepToday(userId)
  const [open, setOpen] = useState<SleepWindow>()
  const { records, offset, busy } = list
  // Nothing typed for one account is left open for the next.
  useEffect(() => setOpen(undefined), [userId])

  /** A change of the records; the list and the day's summary read again. */
  const change = async (
    action: () => Promise<unknown>,
    messages: { done: string; failed: string },
    firstPage = true,
  ) => {
    const changed = await list.run(async () => {
      await action()
      if (userId) invalidateSleep(userId)
    }, messages)
    if (!changed) return false
    if (firstPage) list.showFirst()
    else list.reload()
    return true
  }

  return (
    <div>
      <div className="flex items-start justify-between gap-3 border-b border-n-line px-4 py-3">
        <p className="text-n-sm text-n-muted">
          {today
            ? say('sleep.lead', { hour: today.settings.dayStartHour })
            : '\u00a0'}
        </p>
        <button
          type="button"
          aria-haspopup="dialog"
          disabled={busy}
          className={newButtonLook(
            'primary',
            'h-9 shrink-0 gap-1 px-4 text-n-sm',
          )}
          onClick={() => {
            list.clearMessages()
            setOpen({ kind: 'form' })
          }}
        >
          <Plus aria-hidden="true" className="size-4" />
          {say('sleep.add')}
        </button>
      </div>
      {today && (
        <NewSleepAnalysis
          dayStartHour={today.settings.dayStartHour}
          revision={list.revision}
        />
      )}
      <p
        role={list.error ? 'alert' : 'status'}
        className={cn(
          'min-h-5 px-4 pt-2 text-n-sm',
          list.error ? 'text-n-danger' : 'text-n-muted',
        )}
      >
        {list.error || list.notice}
      </p>
      {list.loading ? (
        <p role="status" className="px-4 py-6 text-n-sm text-n-muted">
          {say('sleep.loading')}
        </p>
      ) : !records.length ? (
        list.error ? (
          <div className="px-4 py-6">
            <p className="text-n-sm text-n-muted">{say('sleep.load-failed')}</p>
            <button
              type="button"
              className={newButtonLook('secondary', 'mt-2 h-9 px-4 text-n-sm')}
              onClick={list.reload}
            >
              {say('sleep.reload')}
            </button>
          </div>
        ) : (
          <p className="px-4 py-10 text-center text-n-muted">
            {say('sleep.empty')}
          </p>
        )
      ) : (
        <ul aria-label={say('sleep.list')}>
          {records.map((record, index) => {
            // The list is newest first: the night before is next.
            const before =
              index + 1 < records.length ? records[index + 1] : undefined
            return (
              <SleepRow
                key={record.id}
                record={record}
                latest={index === 0 && offset === 0}
                busy={busy}
                onEdit={() => {
                  list.clearMessages()
                  setOpen({ kind: 'form', record })
                }}
                onNap={(nap) =>
                  void change(
                    () =>
                      sleepCall((engine) =>
                        engine.sleeps.update(record.id, {
                          sleptAt: record.sleptAt,
                          wokeAt: record.wokeAt,
                          nap,
                          expectedUpdatedAt: record.updatedAt,
                        }),
                      ),
                    {
                      done: nap
                        ? say('sleep.done.nap')
                        : say('sleep.done.not-nap'),
                      failed: say('sleep.failed.save'),
                    },
                    false,
                  )
                }
                onJoin={
                  before && oneNight(before, record)
                    ? () =>
                        void change(
                          () => mergeNight(before, record),
                          {
                            done: say('sleep.done.joined'),
                            failed: say('sleep.failed.join'),
                          },
                          false,
                        )
                    : undefined
                }
                onDelete={() => {
                  list.clearMessages()
                  setOpen({ kind: 'delete', record })
                }}
              />
            )
          })}
        </ul>
      )}
      {(offset > 0 || records.length >= recordPageSize) && (
        <div className="flex items-center justify-center gap-3 px-4 py-4">
          <button
            type="button"
            disabled={busy || list.loading || offset === 0}
            className={newButtonLook('secondary', 'h-9 px-4 text-n-sm')}
            onClick={() =>
              list.setOffset((value) => Math.max(0, value - recordPageSize))
            }
          >
            {say('sleep.prev')}
          </button>
          <span className="text-n-sm text-n-muted">
            {say('sleep.page', { page: offset / recordPageSize + 1 })}
          </span>
          <button
            type="button"
            disabled={
              busy ||
              list.loading ||
              !!list.error ||
              records.length < recordPageSize ||
              offset + recordPageSize > lastRecordOffset
            }
            className={newButtonLook('secondary', 'h-9 px-4 text-n-sm')}
            onClick={() => list.setOffset((value) => value + recordPageSize)}
          >
            {say('sleep.next')}
          </button>
        </div>
      )}

      {open?.kind === 'form' && (
        <SleepDialog
          key={open.record?.id ?? 'new'}
          record={open.record}
          busy={busy}
          error={list.error}
          onClose={() => setOpen(undefined)}
          onSave={(input: SleepInput) => {
            const editing = open.record
            void change(
              () =>
                sleepCall((engine) =>
                  editing
                    ? // An edit made elsewhere since the list was read is
                      // not lost.
                      engine.sleeps.update(editing.id, {
                        ...input,
                        expectedUpdatedAt: editing.updatedAt,
                      })
                    : engine.sleeps.create(input),
                ),
              editing
                ? {
                    done: say('sleep.done.saved'),
                    failed: say('sleep.failed.save'),
                  }
                : {
                    done: say('sleep.done.added'),
                    failed: say('sleep.failed.add'),
                  },
            ).then((saved) => {
              if (saved) setOpen(undefined)
            })
          }}
        />
      )}
      {open?.kind === 'delete' && (
        <NewDialog
          title={say('sleep.delete-title', {
            when: when((open.record.sleptAt ?? open.record.wokeAt)!),
          })}
          closable={!busy}
          onClose={() => setOpen(undefined)}
          footer={
            <button
              type="button"
              disabled={busy}
              className={newButtonLook(
                'primary',
                'h-9 bg-n-danger px-4 text-n-sm hover:bg-n-danger',
              )}
              onClick={() =>
                void change(
                  () =>
                    sleepCall((engine) =>
                      // A change made elsewhere since the list was read
                      // is not deleted unseen.
                      engine.sleeps.remove(
                        open.record.id,
                        open.record.updatedAt,
                      ),
                    ),
                  {
                    done: say('sleep.done.deleted'),
                    failed: say('sleep.failed.delete'),
                  },
                  false,
                ).then((deleted) => {
                  if (deleted) setOpen(undefined)
                })
              }
            >
              {busy ? say('sleep.deleting') : say('sleep.delete-confirm')}
            </button>
          }
        >
          <p className="text-n-sm">{say('sleep.delete-body')}</p>
          {list.error && (
            <p role="alert" className="mt-2 text-n-sm text-n-danger">
              {list.error}
            </p>
          )}
        </NewDialog>
      )}
    </div>
  )
}

/** One sleep: its length, when it began and ended, and what can be done. */
function SleepRow({
  record,
  latest,
  busy,
  onEdit,
  onNap,
  onJoin,
  onDelete,
}: {
  record: SleepRecord
  latest: boolean
  busy: boolean
  onEdit: () => void
  onNap: (nap: boolean) => void
  onJoin?: () => void
  onDelete: () => void
}) {
  const { sleptAt, wokeAt } = record
  const sleeping =
    latest &&
    !!sleptAt &&
    !wokeAt &&
    Date.now() - Date.parse(sleptAt) < 24 * 3_600_000 &&
    Date.parse(sleptAt) <= Date.now()
  const headline =
    sleptAt && wokeAt
      ? hoursText((Date.parse(wokeAt) - Date.parse(sleptAt)) / 3_600_000)
      : sleeping
        ? say('sleep.sleeping', {
            hours: hoursText((Date.now() - Date.parse(sleptAt)) / 3_600_000),
          })
        : sleptAt
          ? say('sleep.no-wake')
          : say('sleep.no-sleep')
  const label = when((sleptAt ?? wokeAt)!)
  const small = 'h-8 px-3 text-n-xs'
  return (
    <li aria-label={label} className="border-b border-n-line px-4 py-3">
      <div className="flex items-start justify-between gap-3">
        <p
          className={cn(
            'text-n-xl font-bold tabular-nums',
            !(sleptAt && wokeAt) && 'text-n-muted',
          )}
        >
          {headline}
        </p>
        <button
          type="button"
          aria-haspopup="dialog"
          aria-label={say('sleep.delete')}
          title={say('sleep.delete')}
          disabled={busy}
          className="inline-flex size-8 shrink-0 items-center justify-center rounded-full text-n-muted hover:bg-n-surface hover:text-n-danger focus-visible:outline-2 focus-visible:outline-n-accent disabled:opacity-50"
          onClick={onDelete}
        >
          <Trash2 aria-hidden="true" className="size-4" />
        </button>
      </div>
      <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-n-sm text-n-muted">
        <span>
          <span className="sr-only">{say('sleep.slept-at')} </span>
          {sleptAt ? <time dateTime={sleptAt}>{when(sleptAt)}</time> : '—'}
        </span>
        <span aria-hidden="true">→</span>
        <span>
          <span className="sr-only">{say('sleep.woke-at')} </span>
          {wokeAt ? (
            <time dateTime={wokeAt}>{when(wokeAt)}</time>
          ) : sleeping ? (
            say('sleep.still')
          ) : (
            '—'
          )}
        </span>
      </p>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <label className="mr-1 inline-flex items-center gap-1.5 text-n-sm">
          <input
            type="checkbox"
            className="size-4 accent-n-accent"
            checked={record.nap === true}
            disabled={busy}
            aria-label={say('sleep.nap-of', { when: label })}
            onChange={(event) => onNap(event.target.checked)}
          />
          <span aria-hidden="true">{say('sleep.nap')}</span>
        </label>
        <button
          type="button"
          aria-haspopup="dialog"
          aria-label={say('sleep.edit-of', { when: label })}
          disabled={busy}
          className={newButtonLook('secondary', small)}
          onClick={onEdit}
        >
          {say('sleep.edit')}
        </button>
        {onJoin && (
          <button
            type="button"
            disabled={busy}
            className={newButtonLook('secondary', small)}
            onClick={onJoin}
          >
            {say('sleep.join')}
          </button>
        )}
      </div>
    </li>
  )
}
