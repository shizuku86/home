import type { RoutineStep } from '../../apps/web/src/lib/routine/routine-types'

/** A routine without the covering screens' layout, for tests of its list. */
export const plainSteps: RoutineStep[] = [
  { id: 'wake', kind: 'wake', label: 'おはよう' },
  { id: 'water', kind: 'check', label: '水を飲む' },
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
  { id: 'face', kind: 'check', label: '顔を洗う' },
  { id: 'shave', kind: 'check', label: 'ひげをそる' },
  { id: 'weight', kind: 'weight', label: '体重を測る' },
  { id: 'dress', kind: 'check', label: '着替える' },
]
