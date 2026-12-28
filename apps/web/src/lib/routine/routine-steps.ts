import type { RoutineStep, RoutineStepKind } from './routine-types'
import { videoIdOf } from './youtube'
import { checkIdOf, labelOf } from '../day-checks/check-labels'
import { checkListOf } from '../day-checks/check-list'

import { textOf } from '../text/text'
import routineText from '../../text/routine.gen'

const say = textOf(routineText)
/** The most steps a routine has. */
export const MOST_STEPS = 20

const kinds: readonly RoutineStepKind[] = ['wake', 'video', 'weight', 'check']
/** Kinds done by another record: one step of each at most. */
export const singleKinds: readonly RoutineStepKind[] = ['wake', 'weight']

/** The routine until the user changes it. */
export const defaultSteps: readonly RoutineStep[] = [
  {
    id: 'wake',
    kind: 'wake',
    get label() {
      return say('routine-steps.label')
    },
  },
  {
    id: 'water',
    kind: 'check',
    get label() {
      return say('routine-steps.water')
    },
  },
  {
    id: 'radio-1',
    kind: 'video',
    get label() {
      return say('routine-steps.label-2')
    },
    videoId: '_YZZfaMGEOU',
  },
  {
    id: 'radio-2',
    kind: 'video',
    get label() {
      return say('routine-steps.label-3')
    },
    videoId: 'yi1TbzML2cU',
  },
  {
    id: 'face',
    kind: 'check',
    get label() {
      return say('routine-steps.face')
    },
  },
  {
    id: 'shave',
    kind: 'check',
    get label() {
      return say('routine-steps.shave')
    },
  },
  {
    id: 'weight',
    kind: 'weight',
    get label() {
      return say('routine-steps.label-4')
    },
  },
  {
    id: 'dress',
    kind: 'check',
    get label() {
      return say('routine-steps.label-5')
    },
  },
]

/** The longest a screen of the morning can be made to take: an hour. */
export const MOST_SECONDS = 3600

/** Whole seconds a screen can be made to take; undefined otherwise. */
export const secondsOf = (value: unknown) =>
  typeof value === 'number' &&
  Number.isInteger(value) &&
  value >= 0 &&
  value <= MOST_SECONDS
    ? value
    : undefined

function stepOf(value: unknown): RoutineStep | undefined {
  if (typeof value !== 'object' || value === null) return undefined
  const given = value as Partial<Record<keyof RoutineStep, unknown>>
  const id = checkIdOf(given.id)
  const label = labelOf(given.label)
  const kind = kinds.find((k) => k === given.kind)
  if (id === undefined || !label || !kind) return undefined
  const seconds = given.seconds === undefined ? 0 : secondsOf(given.seconds)
  if (seconds === undefined) return undefined
  const step: RoutineStep = {
    id,
    kind,
    label,
    ...(given.together === true && { together: true }),
    ...(seconds > 0 && { seconds }),
  }
  if (kind !== 'video') return step
  const videoId = videoIdOf(given.videoId)
  return videoId ? { ...step, videoId } : undefined
}

/**
 * Steps that can be kept: 1 to 20, IDs not repeated, at most one おはよう
 * and one weight; undefined otherwise.
 */
export function stepsOf(value: unknown): RoutineStep[] | undefined {
  const steps = checkListOf(value, MOST_STEPS, stepOf)
  if (!steps) return undefined
  for (const kind of singleKinds)
    if (steps.filter((s) => s.kind === kind).length > 1) return undefined
  return steps
}
