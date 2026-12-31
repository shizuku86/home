import { appBridge } from '#/lib/app-bridge'
import { useRouterState } from '@tanstack/react-router'
import { useState } from 'react'

import { SleepButtons } from '#/components/sleep-buttons'
import { Button } from '#/components/ui/button'
import { useSleepToday } from '#/lib/sleep/sleep-today'
import { lockedNight, needsRecord } from '#/lib/sleep/today-checks'

import { textOf } from '#/lib/text/text'
import appText from '#/text/app.gen'

const say = textOf(appText)
const clock = (value: Date) =>
  value.toLocaleTimeString('ja-JP', { hour: '2-digit', minute: '2-digit' })

/**
 * Sleep comes first (each person's settings):
 * - until the day's sleep is recorded, every page opens with おはよう and
 *   おやすみ, and the rest of the page fades and cannot be used;
 * - after おやすみ, everything stays closed until おはよう.
 * The settings stay open, so either can be turned off.
 */
export function SleepPrompt({
  user,
  children,
}: {
  user: string
  children: (closed: boolean) => React.ReactNode
}) {
  const today = useSleepToday(user)
  const pathname = useRouterState({
    select: (state) => state.location.pathname,
  })
  // Kept open after a press, to show what was recorded and to undo it.
  const [pressed, setPressed] = useState(false)
  const now = new Date()
  // Elsewhere the night's screen covers (new-ui/morning/routine-cover.tsx).
  const night = appBridge() ? lockedNight(today, now) : undefined
  const asking = !night && needsRecord(today, now)
  const inSettings =
    pathname === '/old/settings' || pathname.startsWith('/old/settings/')
  const shown = !!today && (!!night || asking || pressed)
  const closed = shown && (!!night || asking) && !inSettings

  return (
    <>
      {shown && (
        <section
          aria-label={say('sleep-prompt.h2-3')}
          className="border-b bg-muted/40 px-5 py-5 sm:px-6"
        >
          <div className="mx-auto max-w-5xl">
            <h2 className="text-lg font-semibold">
              {night
                ? say('sleep-prompt.h2')
                : asking
                  ? say('sleep-prompt.h2-2')
                  : say('sleep-prompt.h2-3')}
            </h2>
            {(night || asking) && (
              <p className="mt-1 text-sm text-muted-foreground">
                {night
                  ? say('sleep-prompt.p', {
                      clock: clock(new Date(night.sleptAt!)),
                    })
                  : say('sleep-prompt.p-2')}
              </p>
            )}
            <div className="mt-4">
              <SleepButtons
                dayStartHour={today.settings.dayStartHour}
                only={night ? 'morning' : undefined}
                user={user}
                onChange={() => setPressed(true)}
              />
            </div>
            {!night && !asking && (
              <Button
                className="mt-3"
                size="sm"
                variant="ghost"
                onClick={() => setPressed(false)}
              >
                {say('account-menu.aria-label-2')}
              </Button>
            )}
          </div>
        </section>
      )}
      {children(closed)}
    </>
  )
}
