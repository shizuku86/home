import type { RoutineStep, RoutineStepKind } from './routine-types'
import { videoIdOf } from './youtube'
import { checkIdOf, labelOf } from '../day-checks/check-labels'
import { checkListOf } from '../day-checks/check-list'

/** The most steps a routine has. */
export const MOST_STEPS = 20

const kinds: readonly RoutineStepKind[] = ['wake', 'video', 'weight', 'check']
/** Kinds done by another record: one step of each at most. */
export const singleKinds: readonly RoutineStepKind[] = ['wake', 'weight']

/** The routine until the user changes it. */
export const defaultSteps: readonly RoutineStep[] = [
  { id: 'wake', kind: 'wake', label: 'おはようを記録する' },
  {
    id: 'radio-1',
    kind: 'video',
    label: 'ラジオ体操第一',
    videoId: '_YZZfaMGEOU',
  },
  {
    id: 'radio-2',
    kind: 'video',
    label: 'ラジオ体操第二',
    videoId: 'yi1TbzML2cU',
  },
  { id: 'weight', kind: 'weight', label: '体重を測る' },
  { id: 'dress', kind: 'check', label: '着替える' },
]

function stepOf(value: unknown): RoutineStep | undefined {
  if (typeof value !== 'object' || value === null) return undefined
  const given = value as Partial<Record<keyof RoutineStep, unknown>>
  const id = checkIdOf(given.id)
  const label = labelOf(given.label)
  const kind = kinds.find((k) => k === given.kind)
  if (id === undefined || !label || !kind) return undefined
  if (kind !== 'video') return { id, kind, label }
  const videoId = videoIdOf(given.videoId)
  return videoId ? { id, kind, label, videoId } : undefined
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
