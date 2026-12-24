import { createFileRoute } from '@tanstack/react-router'

import { AlarmPanel } from '#/components/clock/alarm-panel'
import { KeysGate } from '#/components/clock/keys-gate'
import { MissedNotice } from '#/components/clock/missed-notice'
import { StopwatchPanel } from '#/components/clock/stopwatch-panel'
import { TimePanel } from '#/components/clock/time-panel'
import { TimerPanel } from '#/components/clock/timer-panel'
import { SegmentedControl } from '#/components/ui/segmented-control'

import { textOf } from '#/lib/text/text'
import clockText from '#/text/clock.gen'

const say = textOf(clockText)
const tabs = [
  {
    value: 'time',
    get label() {
      return say('alarm-dialog.label')
    },
  },
  {
    value: 'alarm',
    get label() {
      return say('ringing-dialog.title')
    },
  },
  {
    value: 'stopwatch',
    get label() {
      return say('stopwatch-panel.aria-label')
    },
  },
  {
    value: 'timer',
    get label() {
      return say('ringing-dialog.title-2')
    },
  },
] as const
type Tab = (typeof tabs)[number]['value']

export const Route = createFileRoute('/old/clock')({
  validateSearch: (search: Record<string, unknown>): { tab?: Tab } =>
    tabs.some(({ value }) => value === search.tab)
      ? { tab: search.tab as Tab }
      : {},
  component: Clock,
})

function Clock() {
  const tab = Route.useSearch().tab ?? 'time'
  const navigate = Route.useNavigate()
  return (
    <main className="mx-auto max-w-3xl px-5 py-8 sm:px-6 sm:py-12">
      <h1 className="text-3xl font-semibold">{say('clock.h1')}</h1>
      <SegmentedControl
        className="mt-4"
        label={say('clock.label')}
        options={tabs}
        value={tab}
        onChange={(value) =>
          void navigate({ search: value === 'time' ? {} : { tab: value } })
        }
      />
      <MissedNotice />
      {tab === 'time' && <TimePanel />}
      {tab === 'alarm' && (
        <KeysGate>
          <AlarmPanel />
        </KeysGate>
      )}
      {tab === 'stopwatch' && <StopwatchPanel />}
      {tab === 'timer' && (
        <KeysGate>
          <TimerPanel />
        </KeysGate>
      )}
    </main>
  )
}
