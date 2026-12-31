import { useState } from 'react'

import type { CalendarEvent, Repeat } from '#/lib/calendar/calendar-types'
import { eventLimits, repeats } from '#/lib/calendar/calendar-types'
import type { SealedCalendar } from '#/lib/calendar/sealed-calendar'
import { cn } from '#/lib/utils'
import { NewButton } from '../new-button'
import { NewChoice } from '../new-choice'
import { NewDialog } from '../new-dialog'
import { newFieldLook } from '../new-field-look'
import {
  draftOf,
  draftOn,
  endsBefore,
  fieldsOfDraft,
  movedStart,
  movedStartTime,
} from './event-draft'
import type { EventDraft } from './event-draft'

import { textOf } from '#/lib/text/text'
import calendarText from '#/text/calendar.gen'

const say = textOf(calendarText)

/** Runs a change on the open calendar: true once done. */
export type EventChange = (
  work: (calendar: SealedCalendar) => Promise<unknown>,
  messages: { done: string; failed: string },
) => Promise<boolean>

const labelLook = 'grid min-w-0 gap-1 text-n-xs font-bold text-n-muted'

/**
 * 予定を追加 / 予定を変える: the title, when, how it repeats, where, and a
 * memo. Nothing is kept until 保存する; 削除する opens its own window.
 */
export function EventFormDialog({
  event,
  day,
  time,
  busy,
  onChange,
  onDelete,
  onClose,
}: {
  /** The event rewritten; a new one without it. */
  event?: CalendarEvent
  /** The day a new one is on. */
  day: string
  /** The time a new one starts at (`13:00`); 10:00 without it. */
  time?: string
  busy: boolean
  onChange: EventChange
  /** Opens the window that asks before deleting (an event rewritten). */
  onDelete?: () => void
  onClose: () => void
}) {
  const [draft, setDraft] = useState<EventDraft>(() =>
    event ? draftOf(event) : draftOn(day, time),
  )
  const [id] = useState(() => crypto.randomUUID())
  const [working, setWorking] = useState(false)
  const fields = fieldsOfDraft(draft)
  const before = endsBefore(draft)
  const set = (change: Partial<EventDraft>) => setDraft({ ...draft, ...change })
  const save = () => {
    if (!fields || working) return
    setWorking(true)
    void onChange(
      (calendar) =>
        event ? calendar.update(event, fields) : calendar.add(id, fields),
      { done: say('saved'), failed: say('save-failed') },
    ).then((done) => {
      setWorking(false)
      if (done) onClose()
    })
  }
  return (
    <NewDialog
      title={event ? say('form.edit') : say('form.add')}
      closable={!working}
      onClose={onClose}
      footer={
        <div className="flex w-full items-center gap-2">
          {event && onDelete && (
            <NewButton
              look="secondary"
              disabled={working}
              className="h-9 px-4 text-n-danger"
              onClick={onDelete}
            >
              {say('form.delete')}
            </NewButton>
          )}
          <NewButton
            disabled={busy || working || !fields}
            className="ml-auto h-9 px-4"
            onClick={save}
          >
            {working ? say('form.saving') : say('form.save')}
          </NewButton>
        </div>
      }
    >
      <fieldset disabled={working} className="grid gap-4">
        <label className={labelLook}>
          {say('form.title')}
          <input
            className={newFieldLook}
            maxLength={eventLimits.title}
            value={draft.title}
            onChange={(e) => set({ title: e.target.value })}
          />
        </label>
        <label className="flex items-center gap-2 text-n-sm">
          <input
            type="checkbox"
            className="size-4 accent-n-accent"
            checked={draft.allDay}
            onChange={(e) => set({ allDay: e.target.checked })}
          />
          {say('form.all-day')}
        </label>
        <div className="grid grid-cols-2 gap-3">
          <label className={labelLook}>
            {say('form.start-date')}
            <input
              type="date"
              required
              className={newFieldLook}
              value={draft.startDate}
              onChange={(e) => setDraft(movedStart(draft, e.target.value))}
            />
          </label>
          {!draft.allDay && (
            <label className={labelLook}>
              {say('form.start-time')}
              <input
                type="time"
                required
                className={newFieldLook}
                value={draft.startTime}
                onChange={(e) =>
                  setDraft(movedStartTime(draft, e.target.value))
                }
              />
            </label>
          )}
          <label className={cn(labelLook, draft.allDay && 'col-start-1')}>
            {say('form.end-date')}
            <input
              type="date"
              required
              aria-invalid={before || undefined}
              className={newFieldLook}
              value={draft.endDate}
              onChange={(e) => set({ endDate: e.target.value })}
            />
          </label>
          {!draft.allDay && (
            <label className={labelLook}>
              {say('form.end-time')}
              <input
                type="time"
                required
                aria-invalid={before || undefined}
                className={newFieldLook}
                value={draft.endTime}
                onChange={(e) => set({ endTime: e.target.value })}
              />
            </label>
          )}
        </div>
        {before && (
          <p role="alert" className="-mt-2 text-n-sm text-n-danger">
            {say('form.end-before')}
          </p>
        )}
        <div className="grid gap-1">
          <p className="text-n-xs font-bold text-n-muted" aria-hidden="true">
            {say('form.repeat')}
          </p>
          <NewChoice<Repeat>
            legend={say('form.repeat')}
            legendHidden
            fill
            options={repeats.map((value) => ({
              value,
              label: say(`repeat.${value}`),
            }))}
            value={draft.repeat}
            onChange={(repeat) => set({ repeat })}
            disabled={working}
          />
        </div>
        {draft.repeat !== 'none' && (
          <label className={labelLook}>
            {say('form.until')}
            <input
              type="date"
              className={newFieldLook}
              min={draft.startDate}
              value={draft.until}
              onChange={(e) => set({ until: e.target.value })}
            />
            <span className="font-normal">{say('form.until-note')}</span>
          </label>
        )}
        {event && event.repeat !== 'none' && (
          <p className="text-n-sm text-n-muted">{say('form.repeat-note')}</p>
        )}
        <label className={labelLook}>
          {say('form.location')}
          <input
            className={newFieldLook}
            maxLength={eventLimits.location}
            value={draft.location}
            onChange={(e) => set({ location: e.target.value })}
          />
        </label>
        <label className={labelLook}>
          {say('form.memo')}
          <textarea
            className={cn(newFieldLook, 'h-24 resize-y py-2')}
            maxLength={eventLimits.memo}
            value={draft.memo}
            onChange={(e) => set({ memo: e.target.value })}
          />
        </label>
      </fieldset>
    </NewDialog>
  )
}

/** Asks before deleting an event, every repeat of it. */
export function EventDeleteDialog({
  event,
  onChange,
  onClose,
  onDeleted,
}: {
  event: CalendarEvent
  onChange: EventChange
  onClose: () => void
  onDeleted: () => void
}) {
  const [deleting, setDeleting] = useState(false)
  return (
    <NewDialog
      title={say('delete.title', { title: event.title })}
      closable={!deleting}
      onClose={onClose}
      footer={
        <NewButton
          disabled={deleting}
          className="h-9 bg-n-danger px-4 text-white hover:bg-n-danger hover:opacity-85"
          onClick={() => {
            setDeleting(true)
            void onChange((calendar) => calendar.remove(event), {
              done: say('deleted'),
              failed: say('delete-failed'),
            }).then((deleted) => {
              setDeleting(false)
              if (deleted) onDeleted()
            })
          }}
        >
          {deleting ? say('delete.working') : say('delete.confirm')}
        </NewButton>
      }
    >
      <p className="leading-[1.6]">
        {event.repeat === 'none'
          ? say('delete.body')
          : say('delete.body-repeat')}
      </p>
    </NewDialog>
  )
}
