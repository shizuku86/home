import type { DayChecks } from '../day-checks/day-checks-types'
import { mealText } from '../food/food-items'
import type { FoodView } from '../food/food-types'
import { nutrientKeys, nutrientUnits } from '../food/nutrients'
import type { Nutrients } from '../food/nutrients'
import type { SealedFood } from '../sealed-food'
import { dateValue, timeValue } from '../sleep/moment-input'
import { hoursText } from '../sleep/nights'
import type { SleepEngine, SleepRecord } from '../sleep/sleep-types'
import { kgText } from '../weight/weight-values'
import { consultKinds } from './consult-kinds'
import type { ConsultKind } from './consult-kinds'

import { textOf } from '../text/text'
import consultText from '../../text/consult.gen'
import newLifeRecordsText from '../../text/new-life-records.gen'

const say = textOf(consultText)
const sayRecords = textOf(newLifeRecordsText)

/** The records opened in this tab, as the text is made from them. */
export interface ConsultSources {
  food: Pick<SealedFood, 'list'>
  health: Pick<SleepEngine, 'weights' | 'sleeps' | 'routine' | 'cleaning'>
}

const everything = { limit: Number.MAX_SAFE_INTEGER, offset: 0 }

/** The parts said, side by side; those left out are skipped. */
const parts = (...said: (string | undefined)[]) =>
  said.filter(Boolean).join(' / ')
const listed = (names: string[]) => names.join(say('records.list-separator'))
/** Written on one line, so a record's own lines do not look like others. */
const oneLine = (text: string) => text.replace(/\s*\n\s*/g, ' ').trim()

/** The nutrients of a meal's foods added up; those no food says, left out. */
function nutrientsText(meal: FoodView) {
  const total: Nutrients = {}
  for (const item of meal.items ?? [])
    for (const key of nutrientKeys) {
      const amount = item.nutrients?.[key]
      if (amount !== undefined) total[key] = (total[key] ?? 0) + amount
    }
  return listed(
    nutrientKeys.flatMap((key) => {
      const amount = total[key]
      return amount === undefined
        ? []
        : say('records.nutrient', {
            name: sayRecords(`nutrients.${key}`),
            amount: Math.round(amount * 10) / 10,
            unit: nutrientUnits[key],
          })
    }),
  )
}

const mealLine = (meal: FoodView) =>
  `${meal.recordedOn}: ${parts(
    oneLine(mealText(meal)),
    say('records.yen', { yen: meal.amount }),
    nutrientsText(meal),
    meal.timesEaten === undefined
      ? undefined
      : say('records.times-eaten', { count: meal.timesEaten }),
  )}`

const moment = (iso: string) => {
  const at = new Date(iso)
  return `${dateValue(at)} ${timeValue(at)}`
}

function sleepLine({ sleptAt, wokeAt, nap }: SleepRecord) {
  const slept = sleptAt && moment(sleptAt)
  const woke = wokeAt && moment(wokeAt)
  const said =
    slept && woke
      ? say('records.sleep', {
          slept,
          woke,
          hours: hoursText(
            (Date.parse(wokeAt) - Date.parse(sleptAt)) / 3_600_000,
          ),
        })
      : slept
        ? say('records.slept-only', { slept })
        : say('records.woke-only', { woke: woke ?? '' })
  return parts(said, nap ? say('records.nap') : undefined)
}

/** Each day's checks: the items now on the list, done and not. */
function checksLines(
  items: { id: string; label: string }[],
  days: DayChecks[],
): string[] {
  return days.map(({ day, done }) => {
    const names = (checked: boolean) =>
      listed(
        items
          .filter(({ id }) => id in done === checked)
          .map(({ label }) => oneLine(label)),
      ) || say('records.nothing')
    return `${day}: ${parts(
      say('records.checks', { done: names(true) }),
      say('records.not-done', { pending: names(false) }),
    )}`
  })
}

/**
 * The records chosen, of the last `days` days up to today, as the text sent
 * to the AI: shown on the page before it is sent, exactly as it is. Empty
 * when no kind is chosen.
 */
export async function consultRecordsText(
  { food, health }: ConsultSources,
  { kinds, days }: { kinds: ReadonlySet<ConsultKind>; days: number },
  now = new Date(),
): Promise<string> {
  if (!kinds.size) return ''
  const first = new Date(now)
  first.setDate(first.getDate() - (days - 1))
  const from = dateValue(first)
  const to = dateValue(now)
  const within = (day: string) => day >= from && day <= to
  const foodLines = async (kind: 'meals' | 'cooking') =>
    (await food.list(kind, everything))
      .filter((record) => within(record.recordedOn))
      .map(mealLine)

  const read: Record<ConsultKind, () => Promise<string[]>> = {
    meals: () => foodLines('meals'),
    cooking: () => foodLines('cooking'),
    weight: async () =>
      (await health.weights.list())
        .filter(({ day }) => within(day))
        .map(({ day, kg }) => `${day}: ${kgText(kg)}`),
    sleep: async () =>
      (await health.sleeps.list(everything))
        .filter(({ sleptAt, wokeAt }) => {
          const at = wokeAt ?? sleptAt
          return at !== null && within(dateValue(new Date(at)))
        })
        .map(sleepLine),
    routine: async () => {
      // おはよう and the weight are not checked here: their own records say.
      const steps = (await health.routine.steps()).filter(
        ({ kind }) => kind === 'check' || kind === 'video',
      )
      const mornings = await health.routine.days()
      return checksLines(
        steps,
        mornings.filter(({ day }) => within(day)),
      )
    },
    cleaning: async () => {
      const chores = await health.cleaning.chores()
      const cleaned = await health.cleaning.days()
      return checksLines(
        chores,
        cleaned.filter(({ day }) => within(day)),
      )
    },
  }

  const sections: string[] = [say('records.head', { from, to })]
  for (const kind of consultKinds) {
    if (!kinds.has(kind)) continue
    const lines = await read[kind]()
    sections.push(
      [
        say('records.section', { name: say(`kind.${kind}`) }),
        ...(lines.length ? lines : [say('records.none')]),
      ].join('\n'),
    )
  }
  return sections.join('\n\n')
}
