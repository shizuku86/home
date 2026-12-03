import { Link, useRouterState } from '@tanstack/react-router'
import { useState } from 'react'

import { SleepButtons } from '#/components/sleep-buttons'
import { Button } from '#/components/ui/button'
import {
  askLater,
  askedLater,
  needsRecord,
  sleepDayStart,
  useSleepToday,
} from '#/lib/sleep'

/**
 * Until the day's sleep is recorded, every page opens with おはよう and
 * おやすみ and the rest of the page fades (`children` gets `faded`).
 */
export function SleepPrompt({
  user,
  children,
}: {
  user: string
  children: (faded: boolean) => React.ReactNode
}) {
  const today = useSleepToday(user)
  const pathname = useRouterState({
    select: (state) => state.location.pathname,
  })
  // Kept open after a press, to show what was recorded and to undo it.
  const [pressed, setPressed] = useState(false)
  const [, setLater] = useState(0)
  const now = new Date()
  const start = today && sleepDayStart(now, today.settings.dayStartHour)
  const asking =
    !!today &&
    !!start &&
    needsRecord(today, now) &&
    !askedLater(user, start) &&
    // The sleep page has the same buttons at the top.
    pathname !== '/sleep'
  const shown = today && start && (asking || pressed) && pathname !== '/sleep'

  return (
    <>
      {shown && (
        <section
          aria-label="今日の睡眠"
          className="border-b bg-muted/40 px-5 py-5 sm:px-6"
        >
          <div className="mx-auto max-w-5xl">
            <h2 className="text-lg font-semibold">
              {asking ? '今日の睡眠をまだ記録していません' : '今日の睡眠'}
            </h2>
            {asking && (
              <p className="mt-1 text-sm text-muted-foreground">
                ボタンを押すと、今の時刻で記録します。
              </p>
            )}
            <div className="mt-4">
              <SleepButtons
                dayStartHour={today.settings.dayStartHour}
                recent={today.recent}
                user={user}
                onChange={() => setPressed(true)}
              />
            </div>
            <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-sm">
              {asking ? (
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    askLater(user, start)
                    setPressed(false)
                    setLater((n) => n + 1)
                  }}
                >
                  あとで
                </Button>
              ) : (
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => setPressed(false)}
                >
                  閉じる
                </Button>
              )}
              <Link
                className="inline-flex h-8 items-center text-muted-foreground underline-offset-4 hover:underline"
                to="/sleep"
              >
                時刻を指定して記録する
              </Link>
            </div>
          </div>
        </section>
      )}
      {children(!!asking)}
    </>
  )
}
