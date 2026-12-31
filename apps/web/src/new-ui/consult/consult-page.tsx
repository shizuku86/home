import { useEffect, useState } from 'react'

import type { ConsultStatus } from '#/lib/consult/consult-api'
import { hasConsented, keepConsent } from '#/lib/consult/consult-consent'
import { consultLimits } from '#/lib/consult/consult-kinds'
import { consultRecordsText } from '#/lib/consult/consult-records'
import { foodRoute } from '#/lib/food'
import { sleepRoute } from '#/lib/sleep/sleep-route'
import { NewSpaceGate } from '../keys/new-space-gate'
import { ConsultConsent } from './consult-consent'
import { ConsultSetup } from './consult-setup'
import type { ConsultChoice, ConsultRecords } from './consult-setup'
import { ConsultTalk } from './consult-talk'
import { useConsultStatus } from './use-consult-status'
import { useConversation } from './use-conversation'

import { textOf } from '#/lib/text/text'
import consultText from '#/text/consult.gen'

const say = textOf(consultText)

function Waiting({ children }: { children: string }) {
  return (
    <p role="status" className="px-4 py-12 text-center text-n-muted">
      {children}
    </p>
  )
}

/**
 * AI に相談 (docs/consult.md): the user agrees first, chooses which records
 * go with the question, and asks. The records are opened in this tab and
 * only the text shown is sent; the conversation is kept only here.
 */
export function ConsultPage() {
  const { user, status, reload } = useConsultStatus()
  if (!user || !status) return <Waiting>{say('checking')}</Waiting>
  if (status === 'failed') return <Waiting>{say('check-failed')}</Waiting>
  if (!status.services.length) return <Waiting>{say('none')}</Waiting>
  const gate = { name: say('title'), opening: say('opening') }
  return (
    <NewSpaceGate route={sleepRoute} {...gate}>
      <NewSpaceGate route={foodRoute} {...gate}>
        {/* Another user's agreement and conversation are never carried over. */}
        <Agreed key={user} user={user} status={status} reload={reload} />
      </NewSpaceGate>
    </NewSpaceGate>
  )
}

function Agreed(props: {
  user: string
  status: ConsultStatus
  reload: () => Promise<void>
}) {
  const { user } = props
  const [agreed, setAgreed] = useState(() => hasConsented(user))
  const [unsaved, setUnsaved] = useState(false)
  if (!agreed)
    return (
      <ConsultConsent
        onAgree={() => {
          setUnsaved(!keepConsent(user, true))
          setAgreed(true)
        }}
      />
    )
  return (
    <>
      {unsaved && (
        <p role="status" className="px-4 pt-3 text-n-sm text-n-muted">
          {say('consent.unsaved')}
        </p>
      )}
      <Consult {...props} />
      <button
        type="button"
        className="mx-4 mb-8 text-n-sm text-n-accent hover:underline"
        onClick={() => {
          keepConsent(user, false)
          setAgreed(false)
        }}
      >
        {say('consent.stop')}
      </button>
    </>
  )
}

/** The text of the records chosen, read again whenever the choice changes. */
function useRecordsText({ kinds, period }: ConsultChoice): ConsultRecords {
  const [read, setRead] = useState<{
    kinds: ConsultChoice['kinds']
    period: string
    records: ConsultRecords
  }>()
  useEffect(() => {
    let current = true
    const keep = (records: ConsultRecords) => {
      if (current) setRead({ kinds, period, records })
    }
    Promise.all([foodRoute.open(), sleepRoute.open()])
      .then(async ([food, health]) => {
        // A meal just told to ChatGPT is among them.
        await food.moveInbox().catch(() => undefined)
        return consultRecordsText(
          { food, health },
          { kinds, days: Number(period) },
        )
      })
      .then((text) => keep({ state: 'read', text }))
      .catch((cause: unknown) => {
        console.error(cause)
        keep({ state: 'failed' })
      })
    return () => {
      current = false
    }
  }, [kinds, period])
  // Never the text of the choice before this one.
  return read?.kinds === kinds && read.period === period
    ? read.records
    : { state: 'reading' }
}

function Consult({
  user,
  status,
  reload,
}: {
  user: string
  status: ConsultStatus
  reload: () => Promise<void>
}) {
  const [choice, setChoice] = useState<ConsultChoice>(() => ({
    service: status.services[0],
    kinds: new Set(),
    period: '30',
  }))
  const chosen = useRecordsText(choice)
  const conversation = useConversation(user)
  const { topic } = conversation
  // Once it began, a conversation keeps the records it began with.
  const records: ConsultRecords = topic
    ? { state: 'read', text: topic.records }
    : chosen
  const ready =
    records.state === 'read' && records.text.length <= consultLimits.records
  return (
    <>
      <ConsultSetup
        services={status.services}
        choice={choice}
        onChange={setChoice}
        records={records}
        fixed={!!topic}
      />
      <ConsultTalk
        conversation={conversation}
        topic={
          topic ??
          (ready
            ? { service: choice.service, records: records.text }
            : undefined)
        }
        left={status.left}
        onAsked={() => void reload()}
      />
    </>
  )
}
