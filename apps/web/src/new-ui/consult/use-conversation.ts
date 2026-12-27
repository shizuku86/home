import { useEffect, useRef, useState } from 'react'

import { ConsultRefused, askConsult } from '#/lib/consult/consult-api'
import type {
  AnswerEnd,
  ConsultMessage,
  ConsultService,
} from '#/lib/consult/consult-api'
import { consultLimits } from '#/lib/consult/consult-kinds'

import { textOf } from '#/lib/text/text'
import consultText from '#/text/consult.gen'

const say = textOf(consultText)

/** What a conversation is about, fixed once its first question is sent. */
export interface ConsultTopic {
  service: ConsultService
  records: string
}

/** What is said of an answer that did not end by itself. */
function endNote(how: AnswerEnd | 'stopped') {
  switch (how) {
    case 'done':
      return undefined
    case 'stopped':
      return say('talk.stopped')
    case 'cut':
      return say('talk.cut')
    case 'refused':
      return say('talk.refused')
    case 'failed':
      return say('talk.broken')
  }
}

function refusalText(cause: unknown) {
  if (cause instanceof ConsultRefused) {
    if (cause.status === 429) return say('talk.no-left')
    if (cause.status === 401 || cause.status === 409)
      return say('talk.user-changed')
  }
  return say('talk.failed')
}

/**
 * One conversation with the AI, kept only in this page: the questions and
 * answers so far, and the answer being written. A question that got no
 * answer is taken back out, so it can be sent again.
 */
export function useConversation(user: string) {
  const [topic, setTopic] = useState<ConsultTopic>()
  const [messages, setMessages] = useState<ConsultMessage[]>([])
  /** The question under way and its answer so far. */
  const [asking, setAsking] = useState<{ question: string; answer: string }>()
  const [error, setError] = useState<string>()
  const [note, setNote] = useState<string>()
  const running = useRef<AbortController>(undefined)

  // Leaving the page ends the answer.
  useEffect(() => () => running.current?.abort(), [])

  /** Sends a question; true once it has an answer (even a cut one). */
  const ask = async (question: string, about: ConsultTopic) => {
    if (running.current) return false
    const abort = new AbortController()
    running.current = abort
    const first = !topic
    if (first) setTopic(about)
    setError(undefined)
    setNote(undefined)
    setAsking({ question, answer: '' })
    let answer = ''
    let how: AnswerEnd | 'stopped' = 'failed'
    let refusal: string | undefined
    try {
      how = await askConsult(
        {
          ...(topic ?? about),
          messages: [...messages, { role: 'user', text: question }],
        },
        {
          user,
          signal: abort.signal,
          onText: (text) => {
            answer += text
            setAsking({ question, answer })
          },
        },
      )
    } catch (cause) {
      if (abort.signal.aborted) how = 'stopped'
      else if (!answer.trim()) refusal = refusalText(cause)
    }
    running.current = undefined
    setAsking(undefined)
    if (!answer.trim()) {
      if (first) setTopic(undefined)
      setError(refusal ?? endNote(how) ?? say('talk.failed'))
      return false
    }
    setMessages((now) => [
      ...now,
      { role: 'user', text: question },
      { role: 'assistant', text: answer.trim() },
    ])
    setNote(endNote(how))
    return true
  }

  const said = messages.reduce((sum, { text }) => sum + text.length, 0)
  return {
    topic,
    messages,
    asking,
    error,
    note,
    /** No room for another question of any length. */
    full:
      messages.length >= consultLimits.messages ||
      said + consultLimits.question > consultLimits.conversation,
    ask,
    stop: () => running.current?.abort(),
    restart: () => {
      setTopic(undefined)
      setMessages([])
      setError(undefined)
      setNote(undefined)
    },
  }
}

export type Conversation = ReturnType<typeof useConversation>
