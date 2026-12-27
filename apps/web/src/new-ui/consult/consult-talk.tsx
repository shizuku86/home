import { useState } from 'react'

import { consultLimits } from '#/lib/consult/consult-kinds'
import { cn } from '#/lib/utils'
import { NewButton } from '../new-button'
import { newFieldLook } from '../new-field-look'
import type { Conversation, ConsultTopic } from './use-conversation'

import { textOf } from '#/lib/text/text'
import consultText from '#/text/consult.gen'

const say = textOf(consultText)

function Said({ who, children }: { who: string; children: React.ReactNode }) {
  return (
    <li className="border-b border-n-line px-4 py-3">
      <p className="text-n-xs font-bold text-n-muted">{who}</p>
      <p className="mt-1 break-words whitespace-pre-wrap">{children}</p>
    </li>
  )
}

/** The conversation, then the box for the next question. */
export function ConsultTalk({
  conversation,
  topic,
  left,
  onAsked,
}: {
  conversation: Conversation
  /** What the first question will be sent with; none while it cannot be. */
  topic: ConsultTopic | undefined
  /** The questions left today. */
  left: number
  onAsked: () => void
}) {
  const [text, setText] = useState('')
  const { messages, asking, error, note, full } = conversation
  const service = conversation.topic?.service ?? topic?.service ?? 'claude'
  const question = text.trim()
  const send = async () => {
    if (!question || !topic || asking || full || left <= 0) return
    // Put back in the box when it got no answer.
    setText('')
    const answered = await conversation.ask(question, topic)
    if (!answered) setText((now) => now || question)
    onAsked()
  }
  return (
    <section aria-labelledby="consult-talk">
      <h2 id="consult-talk" className="px-4 pt-4 text-n-lg font-bold">
        {say('talk.title')}
      </h2>
      {messages.length || asking ? (
        <ol aria-label={say('talk.title')} aria-busy={!!asking}>
          {messages.map((message, i) => (
            <Said
              key={i}
              who={
                message.role === 'user'
                  ? say('talk.you')
                  : say(`setup.${service}`)
              }
            >
              {message.text}
            </Said>
          ))}
          {asking && (
            <>
              <Said who={say('talk.you')}>{asking.question}</Said>
              <Said who={say(`setup.${service}`)}>
                {asking.answer || say('talk.waiting')}
              </Said>
            </>
          )}
        </ol>
      ) : (
        <p className="px-4 py-3 text-n-sm text-n-muted">{say('talk.empty')}</p>
      )}
      <form
        className="px-4 py-4"
        onSubmit={(event) => {
          event.preventDefault()
          void send()
        }}
      >
        {error && (
          <p role="alert" className="mb-2 text-n-sm text-n-danger">
            {error}
          </p>
        )}
        {note && (
          <p role="status" className="mb-2 text-n-sm text-n-muted">
            {note}
          </p>
        )}
        <label className="block text-n-sm font-bold">
          {say('talk.label')}
          <textarea
            rows={4}
            maxLength={consultLimits.question}
            className={cn(newFieldLook, 'mt-1 block h-auto w-full py-2')}
            value={text}
            onChange={(event) => setText(event.target.value)}
          />
        </label>
        {/* Each button does one thing, always in the same place. */}
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <NewButton
            type="submit"
            disabled={!question || !topic || !!asking || full || left <= 0}
          >
            {say('talk.send')}
          </NewButton>
          <NewButton
            look="secondary"
            disabled={!asking}
            onClick={conversation.stop}
          >
            {say('talk.stop')}
          </NewButton>
          <NewButton
            look="secondary"
            className="ml-auto"
            disabled={!messages.length || !!asking}
            onClick={conversation.restart}
          >
            {say('talk.new')}
          </NewButton>
        </div>
        <p className="mt-2 text-n-xs text-n-muted">
          {full
            ? say('talk.full')
            : left > 0
              ? say('talk.left', { left })
              : say('talk.no-left')}
        </p>
      </form>
    </section>
  )
}
