import { describe, expect, it } from 'vitest'

import { ended, saying, started, stateOf } from './source-states'
import type { SourceStates } from './source-states'

describe('states kept for each source', () => {
  it('keeps two accounts’ changes apart, ending in either order', () => {
    const a = { account: 'a' }
    const b = { account: 'b' }
    let states: SourceStates<object> = new Map()
    // A saves, the page switches to B, which saves too.
    states = started(states, a)
    states = started(states, b)
    expect(stateOf(states, a).running).toBe(1)
    expect(stateOf(states, b).running).toBe(1)
    // B ends first, with an error: A is still running.
    states = saying(states, b, { error: 'B failed' })
    states = ended(states, b)
    expect(stateOf(states, b)).toEqual({
      running: 0,
      error: 'B failed',
      notice: '',
    })
    expect(stateOf(states, a).running).toBe(1)
    // A ends later: B's error stays B's.
    states = saying(states, a, { notice: 'A saved' })
    states = ended(states, a)
    expect(stateOf(states, a)).toEqual({
      running: 0,
      error: '',
      notice: 'A saved',
    })
    expect(stateOf(states, b).error).toBe('B failed')
  })

  it('is idle for a source nothing ran on, or none', () => {
    const states: SourceStates<object> = new Map()
    expect(stateOf(states, {})).toEqual({ running: 0, error: '', notice: '' })
    expect(stateOf(states, undefined).running).toBe(0)
    // Starting again clears what it said; ending never goes below zero.
    const a = {}
    const once = ended(started(saying(states, a, { error: 'x' }), a), a)
    expect(stateOf(once, a)).toEqual({ running: 0, error: '', notice: '' })
    expect(stateOf(ended(once, a), a).running).toBe(0)
  })
})
