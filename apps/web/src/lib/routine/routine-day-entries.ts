import { DayEntries } from '../sealed-records/day-entries'
import { parseStoredRoutineDay } from './parse-stored-routine-day'
import { RoutineTampered } from './routine-errors'
import { ROUTINE_DAY_KIND } from './routine-types'
import type { RoutineStore, StoredRoutineDay } from './routine-types'

/** The mornings of one audience (the sleep records'). */
export class RoutineDayEntries extends DayEntries<
  StoredRoutineDay,
  typeof ROUTINE_DAY_KIND
> {
  constructor(store: RoutineStore, audienceId: string) {
    super(store, audienceId, ROUTINE_DAY_KIND, {
      parse: parseStoredRoutineDay,
      tampered: () =>
        new RoutineTampered('the stored mornings do not match their index'),
    })
  }
}
