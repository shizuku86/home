import {
  Calculator,
  CalendarDays,
  LetterText,
  Ruler,
  Timer,
  Watch,
} from 'lucide-react'

import { CalculatorTool } from './calculator-tool'
import { DatesTool } from './dates-tool'
import { LettersTool } from './letters-tool'
import { StopwatchTool } from './stopwatch-tool'
import { TimerTool } from './timer-tool'
import { UnitsTool } from './units-tool'

/** The tools, in the order of their list; each at /new/utilities/<name>. */
export const utilities = [
  { name: 'calculator', icon: Calculator, Tool: CalculatorTool },
  { name: 'timer', icon: Timer, Tool: TimerTool },
  { name: 'stopwatch', icon: Watch, Tool: StopwatchTool },
  { name: 'units', icon: Ruler, Tool: UnitsTool },
  { name: 'dates', icon: CalendarDays, Tool: DatesTool },
  { name: 'letters', icon: LetterText, Tool: LettersTool },
] as const

export type Utility = (typeof utilities)[number]

export const utilityOf = (name: string): Utility | undefined =>
  utilities.find((utility) => utility.name === name)
