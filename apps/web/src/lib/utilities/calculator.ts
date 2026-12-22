import {
  add,
  CalcError,
  divide,
  formatFraction,
  fraction,
  grouped,
  multiply,
  negate,
  parseFraction,
} from './fraction'
import type { CalcFailure, Fraction } from './fraction'

/**
 * The calculator as plain values. The formula is kept as typed: digits,
 * `.`, `+ - * /`, `( )`, `%`, and `A` at its start for the last answer
 * (exact, however it is shown).
 */
export interface Calculator {
  formula: string
  answer: Fraction | null
  /** The formula just worked out, shown over its answer. */
  solved: string | null
  failure: CalcFailure | null
  /** The newest first. */
  history: { formula: string; answer: string }[]
}

export const digitKeys = [
  '0',
  '1',
  '2',
  '3',
  '4',
  '5',
  '6',
  '7',
  '8',
  '9',
] as const
export type CalcKey =
  | (typeof digitKeys)[number]
  | '.'
  | '+'
  | '-'
  | '*'
  | '/'
  | '('
  | ')'
  | '%'
  | '='
  | 'back'
  | 'clear'

export const idleCalculator: Calculator = {
  formula: '',
  answer: null,
  solved: null,
  failure: null,
  history: [],
}

const longestFormula = 100
const historyLength = 20

/** Works the formula out; brackets left open are closed at its end. */
export function evaluate(formula: string, answer: Fraction | null): Fraction {
  const tokens = formula.match(/\d+\.?\d*|[-+*/()%A]/g) ?? []
  let at = 0
  const primary = (): Fraction => {
    const token = tokens.at(at)
    if (at >= tokens.length || token === undefined)
      throw new CalcError('incomplete')
    at += 1
    if (token === '-') return negate(primary())
    if (token === 'A' && answer) return answer
    if (token === '(') {
      const inside = sum()
      if (tokens[at] === ')') at += 1
      return inside
    }
    if (/^\d/.test(token)) return parseFraction(token)
    throw new CalcError('incomplete')
  }
  const factor = () => {
    const value = primary()
    if (tokens[at] !== '%') return { value, percent: false }
    at += 1
    return { value: multiply(value, fraction(1n, 100n)), percent: true }
  }
  const product = () => {
    let left = factor()
    while (tokens[at] === '*' || tokens[at] === '/') {
      const step = tokens[at] === '*' ? multiply : divide
      at += 1
      left = { value: step(left.value, factor().value), percent: false }
    }
    return left
  }
  function sum(): Fraction {
    let left = product().value
    while (tokens[at] === '+' || tokens[at] === '-') {
      const minus = tokens[at] === '-'
      at += 1
      const right = product()
      // 100 + 10% is 110, as on other calculators.
      const by = right.percent ? multiply(left, right.value) : right.value
      left = add(left, minus ? negate(by) : by)
    }
    return left
  }
  const value = sum()
  if (at < tokens.length) throw new CalcError('incomplete')
  return value
}

const countOf = (text: string, letter: string) => text.split(letter).length - 1

/** The formula with a key added, or as it was when the key cannot stand there. */
export function typed(
  formula: string,
  key: Exclude<CalcKey, '=' | 'back' | 'clear'>,
): string {
  const afterValue = /[\d.%)A]$/.test(formula)
  const closed = /[%)A]$/.test(formula)
  switch (key) {
    case '.': {
      if (closed) return `${formula}*0.`
      const number = /[\d.]*$/.exec(formula)?.[0] ?? ''
      if (number.includes('.')) return formula
      return number ? `${formula}.` : `${formula}0.`
    }
    case '(':
      return afterValue ? `${formula}*(` : `${formula}(`
    case ')':
      return afterValue && countOf(formula, '(') > countOf(formula, ')')
        ? `${formula})`
        : formula
    case '%':
      return afterValue && !formula.endsWith('%') ? `${formula}%` : formula
    case '-':
      // Also the sign of what follows: 5 × −3.
      return /[-+]$/.test(formula) ? `${formula.slice(0, -1)}-` : `${formula}-`
    case '+':
    case '*':
    case '/': {
      const before = formula.replace(/[-+*/]+$/, '')
      return !before || before.endsWith('(') ? formula : before + key
    }
    default:
      if (closed) return `${formula}*${key}`
      // No 05.
      return /(^|[^\d.])0$/.test(formula)
        ? formula.slice(0, -1) + key
        : formula + key
  }
}

export const showFormula = (formula: string, answer: Fraction | null) =>
  formula
    .replace(/\d+(\.\d*)?/g, grouped)
    .replaceAll('*', '×')
    .replaceAll('/', '÷')
    .replaceAll('-', '−')
    .replace('A', answer ? formatFraction(answer) : '')

const failureOf = (cause: unknown): CalcFailure => {
  if (cause instanceof CalcError) return cause.failure
  throw cause
}

/** What the formula comes to so far; undefined while it says nothing new. */
export function preview({ formula, answer }: Calculator) {
  if (!/.[-+*/%(]/.test(formula)) return undefined
  try {
    return formatFraction(evaluate(formula, answer))
  } catch (cause) {
    failureOf(cause)
    return undefined
  }
}

export function press(state: Calculator, key: CalcKey): Calculator {
  const { formula, answer, history } = state
  if (key === 'clear') return { ...idleCalculator, history }
  if (key === '=') {
    // Pressed again, it changes nothing.
    if (!formula || formula === 'A') return state
    try {
      const value = evaluate(formula, answer)
      const solved = showFormula(formula, answer)
      return {
        formula: 'A',
        answer: value,
        solved,
        failure: null,
        history: [
          { formula: solved, answer: formatFraction(value) },
          ...history,
        ].slice(0, historyLength),
      }
    } catch (cause) {
      return { ...state, failure: failureOf(cause) }
    }
  }
  const next =
    key === 'back'
      ? formula.slice(0, -1)
      : // After an answer a number starts over; an operator goes on from it.
        typed(formula === 'A' && /[\d.(]/.test(key) ? '' : formula, key)
  if (next === formula || next.length > longestFormula)
    return state.failure ? { ...state, failure: null } : state
  return { ...state, formula: next, solved: null, failure: null }
}

/** The calculator's key for a key of the keyboard, if it has one. */
export function keyOfKeyboard(key: string): CalcKey | undefined {
  if (/^[\d.+\-*/()%=]$/.test(key)) return key as CalcKey
  if (key === 'Enter') return '='
  if (key === 'Backspace') return 'back'
  if (key === 'Escape' || key === 'Delete') return 'clear'
  return undefined
}
