import { changeSignal } from '../change-signal'

// The morning routine's plan was changed, or a morning finished.

export const { listen: onRoutineChanged, tell: routineChanged } = changeSignal()
