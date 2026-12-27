import { Link } from '@tanstack/react-router'

import { dayPart, weekdayOf } from '#/lib/calendar/calendar-days'
import type { LifeRecord } from '#/lib/calendar/life-records'
import { isTimed } from '#/lib/calendar/life-records'
import { recordItem } from '#/lib/calendar/timeline'
import { weekdayNames } from '#/lib/text/weekday-names'
import { newButtonLook } from '../new-button-look'
import { NewDialog } from '../new-dialog'
import {
  recordDetail,
  recordPages,
  recordTitle,
  shortDate,
  whenOf,
} from './record-look'

import { textOf } from '#/lib/text/text'
import calendarText from '#/text/calendar.gen'

const say = textOf(calendarText)

/**
 * A record of 生活, read: when, and what was done. It is corrected on its
 * own page, opened from here.
 */
export function RecordDialog({
  record,
  onClose,
}: {
  record: LifeRecord
  onClose: () => void
}) {
  const day = dayPart(record.start)
  const checks =
    record.kind === 'routine' || record.kind === 'cleaning'
      ? record.items
      : undefined
  return (
    <NewDialog
      title={recordTitle(record)}
      onClose={onClose}
      footer={
        <Link
          to={recordPages[record.kind]}
          className={newButtonLook('primary', 'h-9 px-4 text-n-sm')}
        >
          {say('record.page')}
        </Link>
      }
    >
      <p className="text-n-sm text-n-muted tabular-nums">
        {say('day.heading', {
          month: Number(day.slice(5, 7)),
          day: Number(day.slice(8, 10)),
          weekday: weekdayNames()[weekdayOf(day)],
        })}{' '}
        {whenOf(recordItem(record), day)}
      </p>
      {checks ? (
        <ul className="mt-2 grid gap-1">
          {checks.map((item, index) => (
            <li key={index} className="flex justify-between gap-3">
              <span className="min-w-0 [overflow-wrap:anywhere]">
                {item.label ?? say('record.removed')}
              </span>
              <span className="shrink-0 text-n-sm text-n-muted tabular-nums">
                {/* Checked on another day than the one it is for. */}
                {isTimed(record)
                  ? item.at.slice(11)
                  : say('record.checked-later', {
                      at: `${shortDate(item.at)} ${item.at.slice(11)}`,
                    })}
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-2 text-n-lg font-bold [overflow-wrap:anywhere] whitespace-pre-line">
          {recordDetail(record)}
        </p>
      )}
      {record.kind === 'meal' && record.amount > 0 && (
        <p className="mt-1 text-n-sm text-n-muted">
          {say('record.yen', { yen: record.amount.toLocaleString('ja-JP') })}
        </p>
      )}
    </NewDialog>
  )
}
