import { useEffect, useRef } from 'react'
import { Delete } from 'lucide-react'

import {
  digitKeys,
  idleCalculator,
  keyOfKeyboard,
  press,
  preview,
  showFormula,
} from '#/lib/utilities/calculator'
import type { CalcKey } from '#/lib/utilities/calculator'
import { createToolState } from '#/lib/utilities/tool-state'
import { cn } from '#/lib/utils'
import { NewButton } from '../new-button'

import { textOf } from '#/lib/text/text'
import newUtilitiesText from '#/text/new-utilities.gen'

const say = textOf(newUtilitiesText)
const calculator = createToolState(idleCalculator)
const send = (key: CalcKey) => calculator.change((state) => press(state, key))

/** The keys but the digits: what is drawn, and how it is read. */
const signs = {
  clear: ['AC', 'calc.key.clear'],
  '(': ['(', 'calc.key.open'],
  ')': [')', 'calc.key.close'],
  back: [<Delete aria-hidden="true" className="size-6" />, 'calc.key.back'],
  '/': ['÷', 'calc.key.divide'],
  '*': ['×', 'calc.key.multiply'],
  '-': ['−', 'calc.key.minus'],
  '+': ['+', 'calc.key.plus'],
  '.': ['.', 'calc.key.point'],
  '%': ['%', 'calc.key.percent'],
  '=': ['=', 'calc.key.equals'],
} as const

const rows: CalcKey[] = [
  ...(['clear', '(', ')', 'back'] as const),
  ...(['7', '8', '9', '/'] as const),
  ...(['4', '5', '6', '*'] as const),
  ...(['1', '2', '3', '-'] as const),
  ...(['0', '.', '%', '+'] as const),
  '=',
]
const isDigit = (key: CalcKey): key is (typeof digitKeys)[number] =>
  digitKeys.some((digit) => digit === key)

/**
 * The calculator: the whole formula as typed and what it comes to so far.
 * The keyboard types into it too, wherever the page's focus is but in a
 * field or a window.
 */
export function CalculatorTool() {
  const state = calculator.useValue()
  const ref = useRef<HTMLDivElement>(null)
  const { formula, answer, solved, failure, history } = state
  const coming = preview(state)

  useEffect(() => {
    // Off the link that opened it, so Enter is =, not that link again.
    ref.current?.focus({ preventScroll: true })
    const onKey = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey || event.isComposing)
        return
      const target = event.target instanceof Element ? event.target : null
      if (target?.closest('input, textarea, select, [role="menu"]')) return
      // Enter on a button or a link presses that.
      if (event.key === 'Enter' && target?.closest('a, button')) return
      if (document.querySelector('dialog[open]')) return
      const key = keyOfKeyboard(event.key)
      if (!key) return
      event.preventDefault()
      send(key)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  return (
    <div ref={ref} tabIndex={-1} className="px-4 py-4 outline-none">
      <div className="flex min-h-36 flex-col justify-end gap-1 rounded-2xl bg-n-surface px-4 py-3 text-right tabular-nums">
        <p className="min-h-[1.5em] text-n-sm break-all text-n-muted">
          {solved !== null && `${solved} =`}
        </p>
        <p
          data-testid="calculator-formula"
          className="text-n-3xl leading-tight font-bold break-all"
        >
          {showFormula(formula, answer) || '0'}
        </p>
        <p
          role="status"
          aria-label={say('calc.result')}
          className={cn(
            'min-h-[1.5em] break-all',
            failure ? 'text-n-sm text-n-danger' : 'text-n-lg text-n-muted',
          )}
        >
          {failure
            ? say(`calc.${failure}`)
            : coming !== undefined && `= ${coming}`}
        </p>
      </div>
      <div
        role="group"
        aria-label={say('calc.keys')}
        className="mt-3 grid grid-cols-4 gap-2"
      >
        {rows.map((key) => (
          <button
            key={key}
            type="button"
            aria-label={isDigit(key) ? undefined : say(signs[key][1])}
            // The focus stays off the key pressed, so Enter after it is =.
            onMouseDown={(event) => {
              event.preventDefault()
              ref.current?.focus({ preventScroll: true })
            }}
            onClick={() => send(key)}
            className={cn(
              'flex h-14 touch-manipulation items-center justify-center rounded-full text-n-xl select-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-n-accent',
              key === '='
                ? 'col-span-4 bg-n-ink font-bold text-n-bg hover:opacity-85'
                : isDigit(key) || key === '.'
                  ? 'border border-n-line hover:bg-n-surface'
                  : 'bg-n-surface font-bold hover:bg-n-line',
            )}
          >
            {isDigit(key) ? key : signs[key][0]}
          </button>
        ))}
      </div>
      <p className="mt-3 text-n-xs text-n-muted">{say('calc.note')}</p>
      <section className="mt-6 border-t border-n-line pt-4">
        <div className="flex h-10 items-center justify-between">
          <h3 className="font-bold">{say('calc.history')}</h3>
          <NewButton
            look="secondary"
            className={cn(
              'h-9 px-4 text-n-sm',
              history.length === 0 && 'invisible',
            )}
            onClick={() =>
              calculator.change((current) => ({ ...current, history: [] }))
            }
          >
            {say('calc.history-clear')}
          </NewButton>
        </div>
        {history.length === 0 ? (
          <p className="mt-2 text-n-sm text-n-muted">
            {say('calc.history-empty')}
          </p>
        ) : (
          <ol aria-label={say('calc.history')} className="mt-2 tabular-nums">
            {history.map((past, index) => (
              <li
                key={history.length - index}
                className="border-b border-n-line py-2 text-right break-all last:border-b-0"
              >
                <span className="text-n-sm text-n-muted">
                  {past.formula} ={' '}
                </span>
                <span className="font-bold">{past.answer}</span>
              </li>
            ))}
          </ol>
        )}
      </section>
    </div>
  )
}
