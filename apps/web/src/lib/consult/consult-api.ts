import { apiFetch } from '../api/api-fetch'

export type ConsultService = 'claude' | 'openai'

export interface ConsultStatus {
  /** The AI services set up; none until their keys are. */
  services: ConsultService[]
  /** The questions left today. */
  left: number
  limit: number
}

export interface ConsultMessage {
  role: 'user' | 'assistant'
  text: string
}

export type AnswerEnd = 'done' | 'cut' | 'refused' | 'failed'

/** A question not taken: the API's status. */
export class ConsultRefused extends Error {
  constructor(readonly status: number) {
    super(`The question was refused (${status})`)
  }
}

export async function readConsultStatus(): Promise<ConsultStatus> {
  const response = await apiFetch('/consult')
  if (!response.ok) throw new ConsultRefused(response.status)
  return (await response.json()) as ConsultStatus
}

/**
 * Reads an answer, one JSON event a line: hands on its text as it comes,
 * and returns how it ended. One that stops without its end has failed.
 */
export async function readAnswer(
  body: ReadableStream<Uint8Array>,
  onText: (text: string) => void,
): Promise<AnswerEnd> {
  const reader = body.getReader()
  const decoder = new TextDecoder()
  let rest = ''
  for (;;) {
    const { done, value } = await reader.read()
    if (done) return 'failed'
    const lines = (rest + decoder.decode(value, { stream: true })).split('\n')
    rest = lines.pop() ?? ''
    for (const line of lines) {
      if (!line) continue
      const event = JSON.parse(line) as
        { type: 'text'; text: string } | { type: 'end'; how: AnswerEnd }
      if (event.type === 'end') return event.how
      onText(event.text)
    }
  }
}

/** Asks the AI; throws `ConsultRefused` when the question is not taken. */
export async function askConsult(
  question: {
    service: ConsultService
    records: string
    messages: ConsultMessage[]
  },
  {
    user,
    signal,
    onText,
  }: { user: string; signal: AbortSignal; onText: (text: string) => void },
): Promise<AnswerEnd> {
  const response = await apiFetch('/consult', {
    method: 'POST',
    user,
    json: question,
    signal,
  })
  if (!response.ok || !response.body) throw new ConsultRefused(response.status)
  return readAnswer(response.body, onText)
}
