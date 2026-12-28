import { GumTimer } from './gum-timer'
import { useGum } from './use-gum'

import { textOf } from '#/lib/text/text'
import gumText from '#/text/gum.gen'

const say = textOf(gumText)

/** ガム under the clock of the home's right column. */
export function GumCard() {
  const gum = useGum()
  return (
    <section
      aria-label={say('title')}
      className="rounded-2xl bg-n-surface px-5 py-4"
    >
      <div className="mb-3 flex min-h-6 items-baseline justify-between gap-3">
        <h2 className="text-n-lg font-bold">{say('title')}</h2>
        {gum.state && (
          <p className="text-n-sm text-n-muted">
            {say('today', { count: gum.state.count })}
          </p>
        )}
      </div>
      <GumTimer gum={gum} />
    </section>
  )
}
