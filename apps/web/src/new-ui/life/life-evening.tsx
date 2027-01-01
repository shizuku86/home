import { Moon } from 'lucide-react'

import { beginEvening } from '#/lib/routine/evening-early'
import { NIGHT_FROM_HOUR, eveningProgress } from '#/lib/routine/evening-stage'
import type { MorningRecords } from '#/lib/routine/routine-morning'
import { NewButton } from '../new-button'
import { Row } from './life-row'

import { textOf } from '#/lib/text/text'
import newLifeText from '#/text/new-life.gen'

const say = textOf(newLifeText)

/**
 * 夜のルーティン on the day's list: how far it has come, and begun here
 * before its hour (docs/evening.md).
 */
export function EveningRow({
  records,
  now,
}: {
  records: MorningRecords
  now: Date
}) {
  const evening = eveningProgress(records, now)
  if (!evening) return null
  const { day, done, count, doneAt, open } = evening
  return (
    <Row
      label={say('evening')}
      doneAt={doneAt}
      state={doneAt ? undefined : say('evening-count', { done, count })}
      mark={<Moon aria-hidden="true" className="size-5" />}
    >
      {doneAt ? null : open ? (
        <NewButton onClick={() => beginEvening(day)}>
          {say('evening-begin')}
        </NewButton>
      ) : (
        <p className="text-n-sm text-n-muted">
          {say('evening-from', { hour: NIGHT_FROM_HOUR })}
        </p>
      )}
    </Row>
  )
}
