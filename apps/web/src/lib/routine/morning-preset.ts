import type { RoutineStep } from './routine-types'

import { textOf } from '../text/text'
import routineText from '../../text/routine.gen'

const say = textOf(routineText)

const dryer = (): RoutineStep => ({
  id: 'dryer',
  kind: 'check',
  label: say('morning.dryer'),
  seconds: 60,
})
const bathDoor = (): RoutineStep => ({
  id: 'bath-door',
  kind: 'check',
  label: say('morning.bath-door'),
  together: true,
})

/** Kept with the steps: which of the preset's later steps they have had. */
export const PRESET = 1

/**
 * Steps kept from before `PRESET`, with the ones the preset has gained
 * since, each under the step it follows there (or the nearest before it
 * that is kept; at the end without any). Once only: one taken out after
 * that stays out.
 */
export function withPresetSteps(steps: RoutineStep[]): RoutineStep[] {
  const preset = morningPreset()
  const next = [...steps]
  for (const step of [dryer(), bathDoor()]) {
    if (next.some((kept) => kept.id === step.id)) continue
    const before = preset
      .slice(
        0,
        preset.findIndex((p) => p.id === step.id),
      )
      .map((p) => p.id)
    const after = before
      .reverse()
      .map((id) => next.findIndex((kept) => kept.id === id))
      .find((index) => index >= 0)
    next.splice(after === undefined ? next.length : after + 1, 0, step)
  }
  return next
}

/**
 * The steps the covered mornings start with: nine screens from the water
 * to the clothes, each with the least time it takes.
 */
export const morningPreset = (): RoutineStep[] => [
  { id: 'wake', kind: 'wake', label: say('routine-steps.label') },
  {
    id: 'water',
    kind: 'check',
    label: say('routine-steps.water'),
    seconds: 15,
  },
  {
    id: 'toilet',
    kind: 'check',
    label: say('morning.toilet'),
    together: true,
  },
  {
    id: 'curtain',
    kind: 'check',
    label: say('morning.curtain'),
    seconds: 30,
  },
  { id: 'futon', kind: 'check', label: say('morning.futon'), together: true },
  {
    id: 'radio-1',
    kind: 'video',
    label: say('routine-steps.label-2'),
    videoId: '_YZZfaMGEOU',
    seconds: 180,
  },
  {
    id: 'radio-2',
    kind: 'video',
    label: say('routine-steps.label-3'),
    videoId: 'yi1TbzML2cU',
    seconds: 180,
  },
  {
    id: 'shave',
    kind: 'check',
    label: say('routine-steps.shave'),
    seconds: 60,
  },
  { id: 'face', kind: 'check', label: say('morning.face'), seconds: 120 },
  dryer(),
  { id: 'undress', kind: 'check', label: say('morning.undress'), seconds: 15 },
  {
    id: 'laundry',
    kind: 'check',
    label: say('morning.laundry'),
    together: true,
  },
  bathDoor(),
  {
    id: 'weight',
    kind: 'weight',
    label: say('routine-steps.label-4'),
    together: true,
  },
  { id: 'dress', kind: 'check', label: say('morning.dress'), seconds: 15 },
]
