import { useState } from 'react'
import { BookOpen } from 'lucide-react'

import { lapClock } from '#/lib/clock/lap-clock'
import { releaseControlOf } from '#/lib/control/control-store'
import type { Span } from '#/lib/span/span-types'
import { NewButton } from '../new-button'
import type { Spans } from '../span/use-spans'

import { textOf } from '#/lib/text/text'
import readingText from '#/text/reading.gen'

const say = textOf(readingText)

/**
 * What covers the iOS app while reading: how long it has been, and
 * 読み終わった. Should that fail (no connection to the records, say), the
 * devices can be freed alone, the reading going on.
 */
export function ReadingCover({
  readings,
  reading,
  user,
  onEnd,
}: {
  readings: Spans
  reading: Span
  user: string
  onEnd: () => Promise<void>
}) {
  const [ending, setEnding] = useState(false)
  const { hold } = reading
  return (
    <div className="flex h-full flex-col items-center justify-center px-6 pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] text-center">
      <BookOpen aria-hidden="true" className="size-12 text-n-muted" />
      <h1
        id="app-control-cover-heading"
        className="mt-5 text-n-2xl font-extrabold"
      >
        {say('cover.heading')}
      </h1>
      <p
        role="timer"
        aria-label={say('time')}
        className="mt-4 text-[56px] leading-none font-bold tabular-nums"
      >
        {lapClock(readings.now - reading.startedAt).text}
      </p>
      <p className="mt-4 text-n-muted">{say('cover.note')}</p>
      <div className="mt-8 w-full max-w-[360px]">
        <NewButton
          disabled={ending || readings.busy}
          className="h-12 w-full"
          onClick={() => {
            setEnding(true)
            void onEnd().finally(() => setEnding(false))
          }}
        >
          {ending ? say('cover.ending') : say('end')}
        </NewButton>
      </div>
      {readings.error && !ending && (
        <>
          <p role="alert" className="mt-4 text-n-sm text-n-danger">
            {readings.error}
          </p>
          {hold !== undefined && (
            <NewButton
              look="secondary"
              className="mt-4 h-12 w-full max-w-[360px]"
              onClick={() => {
                releaseControlOf(user, hold).catch(() => undefined)
              }}
            >
              {say('cover.free')}
            </NewButton>
          )}
        </>
      )}
    </div>
  )
}
