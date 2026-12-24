import { Link, createFileRoute } from '@tanstack/react-router'
import { Settings2 } from 'lucide-react'
import { useEffect, useState } from 'react'

import { Loading } from '#/components/loading'
import { RecordMessages } from '#/components/records/record-messages'
import { RoutineHistory } from '#/components/routine/routine-history'
import { RoutineStepCard } from '#/components/routine/routine-step-card'
import { useRoutine } from '#/components/routine/use-routine'
import { SpaceGate } from '#/components/space-gate'
import { authClient } from '#/lib/auth-client'
import { morningOf, morningSteps } from '#/lib/routine/routine-morning'
import { sleepRoute } from '#/lib/sleep/sleep-route'
import { kgText } from '#/lib/weight/weight-values'

import { textOf } from '#/lib/text/text'
import routineText from '#/text/routine.gen'

const say = textOf(routineText)
export const Route = createFileRoute('/old/routine')({
  component: GatedRoutine,
})

function GatedRoutine() {
  // The routine is kept with the encrypted health records: the page opens
  // them first, asking for the password when the keys are closed.
  return (
    <SpaceGate
      route={sleepRoute}
      title={say('routine.title')}
      opening={say('routine.opening')}
    >
      <Routine />
    </SpaceGate>
  )
}

/** Now, again every minute: a page left open moves on to the next morning. */
function useNow() {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 60_000)
    return () => clearInterval(timer)
  }, [])
  return now
}

const morningText = (day: string) => {
  const [y, m, d] = day.split('-').map(Number)
  return new Date(y, m - 1, d).toLocaleDateString('ja-JP', {
    month: 'long',
    day: 'numeric',
    weekday: 'short',
  })
}

function Routine() {
  const user = authClient.useSession().data?.user.id
  const routine = useRoutine()
  const { records, busy } = routine
  const now = useNow()
  if (!user) return null
  const today = records && morningOf(now, records.dayStartHour)
  const states = records && today ? morningSteps(today, records) : undefined
  const done = states?.filter((s) => s.doneAt).length ?? 0
  return (
    <main className="mx-auto max-w-3xl px-5 py-8 sm:px-6 sm:py-12">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-3xl font-semibold">{say('routine.title')}</h1>
          {today && states && (
            <p className="mt-2 text-sm text-muted-foreground">
              {say('routine.p', { morningText: morningText(today) })}{' '}
              <span data-testid="routine-progress">
                {say('routine.span', { done, length: states.length })}
              </span>
            </p>
          )}
        </div>
        <Link
          className="inline-flex min-h-11 items-center gap-2 rounded-lg px-3 text-sm font-medium text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
          to="/old/settings/routine"
        >
          <Settings2 aria-hidden="true" className="size-4" />
          {say('routine.link')}
        </Link>
      </div>
      <RecordMessages error={routine.error} notice={routine.notice} />
      {records && today && states ? (
        <>
          {done === states.length && (
            <p
              role="status"
              className="mt-6 rounded-2xl border border-primary/40 bg-primary/5 p-4 text-sm font-medium"
            >
              {say('routine.p-2')}
            </p>
          )}
          <ol
            className="mt-6 grid gap-4"
            aria-label={say('routine.aria-label')}
          >
            {states.map((state, index) => (
              <RoutineStepCard
                key={state.step.id}
                busy={busy}
                dayStartHour={records.dayStartHour}
                morning={today}
                number={index + 1}
                state={state}
                user={user}
                weights={records.weights}
                onCheck={(checked) =>
                  routine.change(
                    (engine) =>
                      engine.routine.mark({
                        day: today,
                        stepId: state.step.id,
                        done: checked,
                      }),
                    {
                      failed: say('routine.failed'),
                    },
                  )
                }
                onWeight={(day, kg) =>
                  routine.change(
                    (engine) => engine.weights.record({ day, kg }),
                    {
                      done: say('routine.done', { kgText: kgText(kg) }),
                      failed: say('routine.failed'),
                    },
                  )
                }
                onWoke={() => void routine.reload()}
              />
            ))}
          </ol>
          <RoutineHistory records={records} today={today} />
        </>
      ) : (
        <Loading className="mt-6" />
      )}
    </main>
  )
}
