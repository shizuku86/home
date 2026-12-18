// What is running and what was last said, kept apart for each source of
// records (the part of the engine of one account): a change still running
// for one account, or its message, never shows on another's page, and
// coming back finds its own again.

export interface SourceState {
  /** How many changes or reads are running. */
  running: number
  error: string
  notice: string
}

export type SourceStates<TSource> = ReadonlyMap<TSource, SourceState>

const idle: SourceState = { running: 0, error: '', notice: '' }

/** The state of `source`; idle when nothing ran on it. */
export const stateOf = <TSource>(
  states: SourceStates<TSource>,
  source: TSource | undefined,
): SourceState => (source !== undefined && states.get(source)) || idle

const withState = <TSource>(
  states: SourceStates<TSource>,
  source: TSource,
  state: SourceState,
) => new Map(states).set(source, state)

/** One more runs on `source`; what it said before is cleared. */
export const started = <TSource>(
  states: SourceStates<TSource>,
  source: TSource,
) =>
  withState(states, source, {
    running: stateOf(states, source).running + 1,
    error: '',
    notice: '',
  })

/** One that ran on `source` ended. */
export const ended = <TSource>(
  states: SourceStates<TSource>,
  source: TSource,
) => {
  const state = stateOf(states, source)
  return withState(states, source, {
    ...state,
    running: Math.max(0, state.running - 1),
  })
}

/** What `source` says now (an error or a notice). */
export const saying = <TSource>(
  states: SourceStates<TSource>,
  source: TSource,
  said: { error?: string; notice?: string },
) =>
  withState(states, source, {
    running: stateOf(states, source).running,
    error: said.error ?? '',
    notice: said.notice ?? '',
  })
