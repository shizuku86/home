import { useEffect, useRef, useState } from 'react'
import { Moon, Sun } from 'lucide-react'

import { useRoutine } from '#/components/routine/use-routine'
import { iosBridge } from '#/lib/app-bridge'
import { authClient } from '#/lib/auth-client'
import { useControl } from '#/lib/control/control-store'
import { useKeyring } from '#/lib/keys/keyring-context'
import { leaveEvening, useBegunEvening } from '#/lib/routine/evening-early'
import { eveningStage } from '#/lib/routine/evening-stage'
import type { EveningStage } from '#/lib/routine/evening-stage'
import { appMorning, morningStage } from '#/lib/routine/morning-screens'
import type { MorningStage } from '#/lib/routine/morning-screens'
import type { MorningRecords } from '#/lib/routine/routine-morning'
import { goodMorning, goodNight } from '#/lib/sleep/presses'
import { refreshSleep, useSleepToday } from '#/lib/sleep/sleep-today'
import { coveringNight } from '#/lib/sleep/today-checks'
import { textScale } from '../accessibility/text-size'
import { useTextSize } from '../accessibility/use-text-size'
import { CoverDialog } from '../cover/cover-dialog'
import { NewButton } from '../new-button'
import { isPhone } from '../phone/slide'
import { EveningCheck } from './evening-check'
import { MorningScreen } from './morning-screen'
import { PressScreen } from './press-screen'

import { textOf } from '#/lib/text/text'
import eveningText from '#/text/evening.gen'
import morningText from '#/text/morning.gen'

const say = textOf(morningText)
const sayEvening = textOf(eveningText)

type Routine = ReturnType<typeof useRoutine>

/** What covers now, おやすみ中 before the evening before the morning. */
type Stage =
  { kind: 'night'; id: string; sleptAt: string } | EveningStage | MorningStage

/**
 * How often the sleep records are read again, and the iOS app told again (a
 * notification may have held it since).
 */
const AGAIN_EVERY = 60_000

const clockOf = (value: string | Date) =>
  new Date(value).toLocaleTimeString('ja-JP', {
    hour: '2-digit',
    minute: '2-digit',
  })

/**
 * The blue screens over the whole app (docs/morning.md, docs/evening.md):
 * - from おやすみ to おはよう, on every device but the Windows app, which
 *   covers the screens itself;
 * - on a phone, and in the iOS app on an iPad too, the evening from 22:00
 *   until おやすみ, and from おはよう the routine's screens until the last
 *   is done. The evening can be begun before its hour, anywhere, and left
 *   until then (evening-early.ts). The iOS app is told, so Screen Time holds the other apps.
 */
export function RoutineCover() {
  const userId = authClient.useSession().data?.user.id
  const signedOut = useKeyring().status === 'signed-out'
  const user = signedOut ? undefined : userId
  const routine = useRoutine()
  const { reload, busy } = routine
  const today = useSleepToday(user)
  // A press shows in `today` at once, in the records only when read again:
  // no moment between the two asks for it twice.
  const records = routine.records && {
    ...routine.records,
    sleeps: today?.recent ?? routine.records.sleeps,
  }
  const control = useControl(user)
  // Known only in the browser. Kept while the page is open: a phone turned
  // on its side is still one.
  const [covers, setCovers] = useState(false)
  const [now, setNow] = useState(() => new Date())
  useEffect(() => setCovers(!!iosBridge() || isPhone()), [])

  const begun = useBegunEvening()
  const early = begun && records ? eveningStage(records, now, true) : undefined

  const night = coveringNight(today, now)
  const due: Stage | undefined = night
    ? { kind: 'night', ...night }
    : covers && records
      ? (eveningStage(records, now) ?? morningStage(records, now))
      : undefined
  const stage = due ?? (early?.day === begun ? early : undefined)
  const every = stage ? 1000 : 20_000
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), every)
    return () => clearInterval(timer)
  }, [every])

  const told = signedOut
    ? 'null'
    : user && records
      ? JSON.stringify({ user, ...appMorning(records, now) })
      : undefined
  const tell = useRef(() => {})
  tell.current = () => {
    if (!told) return
    // An app from before it takes this refuses it: nothing is held.
    iosBridge()
      ?.invoke('morning_changed', { state: JSON.parse(told) as unknown })
      .catch(() => undefined)
  }
  useEffect(() => tell.current(), [told])
  useEffect(() => {
    const timer = setInterval(() => {
      tell.current()
      // A press on another device.
      if (user && document.visibilityState === 'visible')
        void refreshSleep(user)
    }, AGAIN_EVERY)
    return () => clearInterval(timer)
  }, [user])

  // Read again when the sleep records are (a press here or on another
  // device), and when the app is come back to; not while a change is being
  // made, which reads them again itself.
  const again = useRef(() => {})
  again.current = () => {
    setNow(new Date())
    if (covers && !busy) void reload()
  }
  useEffect(() => {
    if (today) again.current()
  }, [today])
  useEffect(() => {
    const shown = () => {
      if (document.visibilityState !== 'visible') return
      again.current()
      tell.current()
      if (user) void refreshSleep(user)
    }
    document.addEventListener('visibilitychange', shown)
    return () => document.removeEventListener('visibilitychange', shown)
  }, [user])

  if (!user || !stage) return null
  // While the devices are held (制御), its own screen covers the iOS app.
  if (control?.controlled && iosBridge()) return null
  return (
    <Cover
      user={user}
      routine={routine}
      records={records}
      stage={stage}
      now={now}
      early={!due}
    />
  )
}

function Cover({
  early,
  ...props
}: ScreenProps & {
  /** Begun before its hour: it can be left. */
  early: boolean
}) {
  const size = useTextSize()
  return (
    <CoverDialog
      labelledBy="routine-cover-heading"
      testId="routine-cover"
      className="n-blue"
      // It stands outside the frame, which sets the size of the text.
      style={{ '--n-text-scale': textScale(size) } as React.CSSProperties}
    >
      <div className="mx-auto flex h-full max-w-[480px] flex-col px-6 pt-[max(1.5rem,env(safe-area-inset-top))] pb-[max(1.5rem,env(safe-area-inset-bottom))]">
        <div className="flex min-h-0 flex-1 flex-col">
          <Screen {...props} />
        </div>
        {early && (
          <NewButton
            look="secondary"
            className="mt-3 h-12 w-full shrink-0"
            onClick={leaveEvening}
          >
            {sayEvening('leave')}
          </NewButton>
        )}
      </div>
    </CoverDialog>
  )
}

interface ScreenProps {
  user: string
  routine: Routine
  /** Read already, but for the night's screen. */
  records: MorningRecords | undefined
  stage: Stage
  now: Date
}

function Screen({ user, routine, records, stage, now }: ScreenProps) {
  const reload = () => routine.reload()
  switch (stage.kind) {
    case 'night':
      return (
        <PressScreen
          key={stage.id}
          user={user}
          icon={Moon}
          clock={clockOf(now)}
          heading={sayEvening('night.heading')}
          note={sayEvening('night.note', { clock: clockOf(stage.sleptAt) })}
          label={sayEvening('night.press')}
          failed={sayEvening('failed')}
          press={() => goodMorning(new Date())}
          onPressed={reload}
        />
      )
    case 'evening':
      return stage.task.kind === 'check' ? (
        <EveningCheck
          key={stage.task.mark}
          routine={routine}
          day={stage.day}
          mark={stage.task.mark}
          label={stage.task.label}
          note={stage.task.note}
          index={stage.index}
          count={stage.count}
        />
      ) : (
        <PressScreen
          key="bed"
          user={user}
          icon={Moon}
          heading={sayEvening('bed.heading')}
          note={sayEvening('bed.note')}
          label={sayEvening('bed.press')}
          failed={sayEvening('failed')}
          error={routine.error}
          press={() => goodNight(new Date())}
          onPressed={reload}
        />
      )
    case 'wake':
      return (
        <PressScreen
          key="wake"
          user={user}
          icon={Sun}
          heading={say('wake.heading')}
          note={say('wake.note')}
          label={say('wake.press')}
          failed={say('failed')}
          error={routine.error}
          press={() => goodMorning(new Date())}
          onPressed={reload}
        />
      )
    case 'screen':
      return (
        records && (
          <MorningScreen
            key={stage.index}
            routine={routine}
            records={records}
            stage={stage}
            now={now.getTime()}
          />
        )
      )
  }
}
