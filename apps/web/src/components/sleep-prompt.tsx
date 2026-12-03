import { useRouterState } from '@tanstack/react-router'
import { useState } from 'react'

import { SleepButtons } from '#/components/sleep-buttons'
import { Button } from '#/components/ui/button'
import { lockedNight, needsRecord, useSleepToday } from '#/lib/sleep'

const clock = (value: Date) =>
  value.toLocaleTimeString('ja-JP', { hour: '2-digit', minute: '2-digit' })

/**
 * Sleep comes first (each person's settings):
 * - until the day's sleep is recorded, every page opens with おはよう and
 *   おやすみ, and the rest of the page fades and cannot be used;
 * - after おやすみ, everything stays closed until おはよう.
 * The settings stay open, so either can be turned off; the sleep page has
 * the same buttons itself.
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
  const night = lockedNight(today, now)
  const asking = !night && needsRecord(today, now)
  const onSleepPage = pathname === '/sleep'
  const inSettings =
    pathname === '/settings' || pathname.startsWith('/settings/')
  const shown = !!today && !onSleepPage && (!!night || asking || pressed)
  const closed = shown && (!!night || asking) && !inSettings

  return (
    <>
      {shown && (
        <section
          aria-label="今日の睡眠"
          className="border-b bg-muted/40 px-5 py-5 sm:px-6"
        >
          <div className="mx-auto max-w-5xl">
            <h2 className="text-lg font-semibold">
              {night
                ? 'おやすみ中です'
                : asking
                  ? '今日の睡眠をまだ記録していません'
                  : '今日の睡眠'}
            </h2>
            {(night || asking) && (
              <p className="mt-1 text-sm text-muted-foreground">
                {night
                  ? `${clock(new Date(night.sleptAt!))}に寝たと記録しています。起きたら「おはよう」を押すと、ほかの機能を使えます。`
                  : '記録すると、ほかの機能を使えます。'}
              </p>
            )}
            <div className="mt-4">
              <SleepButtons
                dayStartHour={today.settings.dayStartHour}
                only={night ? 'morning' : undefined}
                recent={today.recent}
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
                閉じる
              </Button>
            )}
          </div>
        </section>
      )}
      {children(closed)}
    </>
  )
}
