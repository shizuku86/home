import { describe, expect, it } from 'vitest'

import { idleCalculator, preview, press, showFormula } from './calculator'
import type { CalcKey, Calculator } from './calculator'
import { formatFraction, fraction, parseFraction } from './fraction'

const type = (keys: string, from: Calculator = idleCalculator) =>
  [...keys].reduce(
    (state, key) =>
      press(
        state,
        key === '<' ? 'back' : key === 'C' ? 'clear' : (key as CalcKey),
      ),
    from,
  )
const shown = ({ formula, answer }: Calculator) => showFormula(formula, answer)

describe('the calculator', () => {
  it.each([
    ['1+2*3=', '7'],
    ['(1+2)*3=', '9'],
    ['0.1+0.2=', '0.3'],
    ['1.1*3-3.3=', '0'],
    ['1/3=*3=', '1'],
    ['1/3=', '0.333333333333'],
    ['2/3=', '0.666666666667'],
    ['5*-3=', '−15'],
    ['-2+5=', '3'],
    ['2(3+4)=', '14'],
    ['(1+2)4=', '12'],
    ['(1+2=', '3'],
    ['1234*1000=', '1,234,000'],
    ['100+10%=', '110'],
    ['100-10%=', '90'],
    ['200*10%=', '20'],
    ['100+10%*2=', '100.2'],
    ['50%=', '0.5'],
  ])('%s is %s', (keys, answer) => {
    expect(shown(type(keys))).toBe(answer)
  })

  it('goes on from an answer, or starts over with a number', () => {
    expect(shown(type('1+2=+4'))).toBe('3+4')
    expect(shown(type('1+2=4'))).toBe('4')
    expect(shown(type('1+2=<'))).toBe('')
  })

  it('leaves out what cannot stand there', () => {
    expect(shown(type('05'))).toBe('5')
    expect(shown(type('1.2.3'))).toBe('1.23')
    expect(shown(type('.5'))).toBe('0.5')
    expect(shown(type('1+*2'))).toBe('1×2')
    expect(shown(type('5*-+2'))).toBe('5+2')
    expect(shown(type('*)%'))).toBe('')
    expect(shown(type('(+'))).toBe('(')
    expect(shown(type('1)'))).toBe('1')
  })

  it('says why it cannot, and keeps the formula to be mended', () => {
    expect(type('1/0=')).toMatchObject({ failure: 'zero', formula: '1/0' })
    expect(type('1+=')).toMatchObject({ failure: 'incomplete', formula: '1+' })
    expect(type('1/0=<2')).toMatchObject({ failure: null, formula: '1/2' })
  })

  it('refuses to grow without end', () => {
    let state = type('99999*99999=')
    for (let i = 0; i < 40; i++) state = type('*', state)
    for (let i = 0; i < 12 && !state.failure; i++) {
      const { answer } = state
      state = { ...state, formula: 'A*A', answer }
      state = press(state, '=')
    }
    expect(state.failure).toBe('large')
  })

  it('pressed again, = changes nothing', () => {
    const once = type('1+2=')
    expect(press(once, '=')).toBe(once)
    expect(once.history).toEqual([{ formula: '1+2', answer: '3' }])
    expect(type('C', once)).toEqual({
      ...idleCalculator,
      history: once.history,
    })
  })

  it('shows what it comes to while typing', () => {
    expect(preview(type('12'))).toBeUndefined()
    expect(preview(type('-5'))).toBeUndefined()
    expect(preview(type('12+'))).toBeUndefined()
    expect(preview(type('12+3'))).toBe('15')
  })
})

describe('formatFraction', () => {
  it.each([
    [parseFraction('123456789012345'), '123,456,789,012,345'],
    [fraction(12345678901234567890n), '1.23456789e19'],
    [fraction(10n ** 15n), '1e15'],
    [fraction(99999999999999999n), '1e17'],
    [fraction(1n, 10n ** 9n), '0.000000001'],
    [fraction(1n, 3n * 10n ** 9n), '3.333333333e-10'],
    [fraction(-1n, 10n ** 20n), '−1e-20'],
    [fraction(0n), '0'],
    [fraction(100n), '100'],
  ])('%s', (value, text) => {
    expect(formatFraction(value)).toBe(text)
  })
})
