import type { RoutineStep, RoutineStepKind } from './routine-types'
import { videoIdOf } from './youtube'

/** The most steps a routine has. */
export const MOST_STEPS = 20
/** The longest name of a step, in characters. */
export const LONGEST_LABEL = 40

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

/** A step's name, trimmed; undefined when empty or too long. */
export function labelOf(value: unknown) {
  if (typeof value !== 'string') return undefined
  const label = value.trim()
  return label && [...label].length <= LONGEST_LABEL ? label : undefined
}

function stepOf(value: unknown): RoutineStep | undefined {
  if (typeof value !== 'object' || value === null) return undefined
  const given = value as Partial<Record<keyof RoutineStep, unknown>>
  const label = labelOf(given.label)
  const kind = kinds.find((k) => k === given.kind)
  if (
    typeof given.id !== 'string' ||
    !/^[A-Za-z0-9_-]{1,64}$/.test(given.id) ||
    !label ||
    !kind
  )
    return undefined
  if (kind !== 'video') return { id: given.id, kind, label }
  const videoId = videoIdOf(given.videoId)
  return videoId ? { id: given.id, kind, label, videoId } : undefined
}

/**
 * Steps that can be kept: 1 to 20, IDs not repeated, at most one おはよう
 * and one weight; undefined otherwise.
 */
export function stepsOf(value: unknown): RoutineStep[] | undefined {
  if (!Array.isArray(value) || value.length < 1 || value.length > MOST_STEPS)
    return undefined
  const steps: RoutineStep[] = []
  for (const item of value) {
    const step = stepOf(item)
    if (!step) return undefined
    steps.push(step)
  }
  const ids = new Set(steps.map((s) => s.id))
  if (ids.size !== steps.length) return undefined
  for (const kind of singleKinds)
    if (steps.filter((s) => s.kind === kind).length > 1) return undefined
  return steps
}
