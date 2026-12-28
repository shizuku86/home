import OpenAI from 'openai'

import type { Answer, Question } from './consult-types'
import { instructions, recordsText } from './instructions'

const model = 'gpt-6.2-sol'

const failure = (code: string | null | undefined) =>
  Object.assign(new Error('The OpenAI response failed'), { code })

/** Asks ChatGPT's model (the OpenAI API); the answer's text as written. */
export async function* askOpenAi(
  apiKey: string,
  { records, messages }: Question,
  signal: AbortSignal,
): Answer {
  const client = new OpenAI({
    apiKey,
    maxRetries: 1,
    // The SDK's own log could hold what was asked.
    logLevel: 'off',
  })
  const stream = await client.responses.create(
    {
      model,
      max_output_tokens: 12_000,
      // Not kept by OpenAI as a stored response.
      store: false,
      stream: true,
      instructions,
      input: messages.map(({ role, text }, i) => ({
        role,
        content:
          i === 0 && records ? `${recordsText(records)}\n\n${text}` : text,
      })),
    },
    { signal },
  )
  let refused = false
  for await (const event of stream)
    switch (event.type) {
      case 'response.output_text.delta':
        yield event.delta
        break
      case 'response.refusal.done':
        refused = true
        break
      case 'response.completed':
        return refused ? 'refused' : 'done'
      case 'response.incomplete':
        return event.response.incomplete_details?.reason === 'content_filter'
          ? 'refused'
          : 'cut'
      case 'response.failed':
        throw failure(event.response.error?.code)
      case 'error':
        throw failure(event.code)
    }
  throw new Error('The OpenAI response ended early')
}
