import type { RoutineStep } from './routine-types'

import { textOf } from '../text/text'
import routineText from '../../text/routine.gen'

const say = textOf(routineText)

/**
 * The steps the covered mornings start with: eight screens from the water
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
  { id: 'undress', kind: 'check', label: say('morning.undress'), seconds: 15 },
  {
    id: 'laundry',
    kind: 'check',
    label: say('morning.laundry'),
    together: true,
  },
  {
    id: 'weight',
    kind: 'weight',
    label: say('routine-steps.label-4'),
    together: true,
  },
  { id: 'dress', kind: 'check', label: say('morning.dress'), seconds: 15 },
]
