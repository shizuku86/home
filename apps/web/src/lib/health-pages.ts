import { Moon, Weight } from 'lucide-react'

/** Every page under 健康, in the order shown. */
export const healthPages = [
  {
    to: '/health/sleep',
    label: '睡眠',
    description: 'おやすみ・おはようの記録と睡眠の分析',
    icon: Moon,
  },
  {
    to: '/health/weight',
    label: '体重',
    description: '毎日の体重と、その移り変わり',
    icon: Weight,
  },
] as const
