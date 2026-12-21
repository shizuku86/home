import { useMemo, useState } from 'react'

import { Loading } from '#/components/loading'
import { SegmentedControl } from '#/components/ui/segmented-control'
import type { NightMark } from '#/lib/night-events/night-marks'
import { nightsOf } from '#/lib/sleep/nights'
import type { SleepInput } from '#/lib/sleep/sleep-types'
import { columnsOf } from './sleep-columns'
import { SleepSummary } from './sleep-summary'
import { useOwnSleeps } from './use-own-sleeps'

import { textOf } from '#/lib/text/text'
import sleepAnalysisText from '#/text/sleep-analysis.gen'

const say = textOf(sleepAnalysisText)
const periods = [
  {
    value: '7',
    get label() {
      return say('sleep-analysis.label')
    },
  },
  {
    value: '30',
    get label() {
      return say('sleep-analysis.label-2')
    },
  },
] as const
type Period = (typeof periods)[number]['value']

/** How long and when the person slept: averages and a bar per day. */
export function SleepAnalysis({
  dayStartHour,
  revision = 0,
  shared,
  sharedMarks,
  title = say('sleep-analysis.text'),
}: {
  dayStartHour: number
  revision?: number
  /** Someone's records shared with this user: shown, not read here. */
  shared?: SleepInput[]
  /** The marks of their night's events, shared with the records. */
  sharedMarks?: NightMark[]
  title?: string
}) {
  const own = useOwnSleeps(revision, shared !== undefined)
  const records = shared ?? own.records
  const marks = shared ? sharedMarks : own.marks
  const failed = own.failed
  const [period, setPeriod] = useState<Period>('7')

  const columns = useMemo(
    () =>
      records &&
      columnsOf(
        nightsOf(records, dayStartHour),
        Number(period),
        dayStartHour,
        marks,
      ),
    [records, period, dayStartHour, marks],
  )

  return (
    <section aria-labelledby="sleep-analysis" className="mt-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="sleep-analysis" className="text-xl font-semibold">
          {title}
        </h2>
        <SegmentedControl
          label={say('sleep-analysis.label-3')}
          labelHidden
          options={periods}
          value={period}
          onChange={setPeriod}
        />
      </div>
      {failed ? (
        <p className="mt-4 text-sm text-muted-foreground">
          {say('sleep-analysis.p')}
        </p>
      ) : !columns ? (
        <Loading className="mt-4" />
      ) : (
        <SleepSummary columns={columns} shared={!!shared} />
      )}
    </section>
  )
}
