import { changeSignal } from '../change-signal'

// A meal was recorded, changed or deleted: 食事 and ガム on 生活 show the
// same records.

export const { listen: onFoodChanged, tell: foodChanged } = changeSignal()
