import { NewButton } from '../new-button'

import { textOf } from '#/lib/text/text'
import consultText from '#/text/consult.gen'

const say = textOf(consultText)

const points = ['where', 'kept', 'choose', 'gone', 'doctor'] as const

/** What is sent where, told before anything can be sent. */
export function ConsultConsent({ onAgree }: { onAgree: () => void }) {
  return (
    <section aria-labelledby="consult-consent" className="px-4 py-6">
      <h2 id="consult-consent" className="text-n-lg font-bold">
        {say('consent.title')}
      </h2>
      <p className="mt-2">{say('consent.lead')}</p>
      <ul className="mt-3 list-disc space-y-2 pl-5">
        {points.map((point) => (
          <li key={point}>{say(`consent.${point}`)}</li>
        ))}
      </ul>
      <NewButton className="mt-6" onClick={onAgree}>
        {say('consent.start')}
      </NewButton>
    </section>
  )
}
