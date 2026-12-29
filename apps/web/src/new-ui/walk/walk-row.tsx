import { Link } from '@tanstack/react-router'
import { Footprints } from 'lucide-react'

import { totalMinutes } from '#/lib/walk/walks'
import { Row } from '../life/life-row'
import { useWalks } from './use-walks'
import { WalkList } from './walk-list'
import { WalkTimer } from './walk-timer'
import { lengthText } from './walk-words'

import { textOf } from '#/lib/text/text'
import walkText from '#/text/walk.gen'

const say = textOf(walkText)

/** 散歩 on 生活: the timer, and the day's walks, each corrected here. */
export function WalkRow() {
  const walks = useWalks()
  const { records } = walks
  return (
    <Row
      label={say('title')}
      doneAt={undefined}
      state={
        records
          ? say('today', { time: lengthText(totalMinutes(records.today)) })
          : ''
      }
      mark={<Footprints aria-hidden="true" className="size-5" />}
    >
      <WalkTimer walks={walks} />
      {records && records.today.length > 0 && (
        <div className="mt-3">
          <WalkList
            label={say('today-list')}
            walks={walks}
            shown={records.today}
          />
        </div>
      )}
      <Link
        to="/life/walk"
        className="mt-3 inline-block text-n-sm text-n-accent hover:underline"
      >
        {say('other-days')}
      </Link>
    </Row>
  )
}
