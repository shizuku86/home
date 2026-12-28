import type { Moved } from '#/lib/food/food-inbox'
import { textOf } from '#/lib/text/text'
import newLifeRecordsText from '#/text/new-life-records.gen'

const say = textOf(newLifeRecordsText)

/** What came from ChatGPT, said once as it is moved in; '' for nothing. */
export const movedText = ({ foods, meals }: Moved) =>
  [
    meals ? say('meals.moved', { count: meals }) : '',
    foods ? say('foods.moved', { count: foods }) : '',
  ]
    .filter(Boolean)
    .join(' ')
