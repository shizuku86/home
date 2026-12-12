import { createFileRoute } from '@tanstack/react-router'

import { AlarmPanel } from '#/components/clock/alarm-panel'
import { KeysGate } from '#/components/clock/keys-gate'
import { MissedNotice } from '#/components/clock/missed-notice'
import { StopwatchPanel } from '#/components/clock/stopwatch-panel'
import { TimePanel } from '#/components/clock/time-panel'
import { TimerPanel } from '#/components/clock/timer-panel'
import { SegmentedControl } from '#/components/ui/segmented-control'

const tabs = [
  { value: 'time', label: '時刻' },
  { value: 'alarm', label: 'アラーム' },
  { value: 'stopwatch', label: 'ストップウォッチ' },
  { value: 'timer', label: 'タイマー' },
] as const
type Tab = (typeof tabs)[number]['value']

export const Route = createFileRoute('/clock')({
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
      <h1 className="text-3xl font-semibold">時計</h1>
      <SegmentedControl
        className="mt-4"
        label="表示"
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
