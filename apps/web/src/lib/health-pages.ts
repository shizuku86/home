import { Moon, Weight } from 'lucide-react'

import { textOf } from './text/text'
import appText from '../text/app.gen'

const say = textOf(appText)
/** Every page under 健康, in the order shown. */
export const healthPages = [
  {
    to: '/old/health/sleep',
    get label() {
      return say('health-pages.label')
    },
    get description() {
      return say('health-pages.description')
    },
    icon: Moon,
  },
  {
    to: '/old/health/weight',
    get label() {
      return say('health-pages.label-2')
    },
    get description() {
      return say('health-pages.description-2')
    },
    icon: Weight,
  },
] as const
