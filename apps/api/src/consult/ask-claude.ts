import Anthropic from '@anthropic-ai/sdk'

import type { Answer, Question } from './consult-types'
import { instructions, recordsText } from './instructions'

const model = 'claude-opus-5-6'

/** Asks Claude (the Claude API); the answer's text as it is written. */
export async function* askClaude(
  apiKey: string,
  { records, messages }: Question,
  signal: AbortSignal,
): Answer {
  const client = new Anthropic({
    apiKey,
    maxRetries: 1,
    // The SDK's own log could hold what was asked.
    logLevel: 'off',
  })
  const stream = client.beta.messages.stream(
    {
      model,
      max_tokens: 12_000,
      output_config: { effort: 'medium' },
      // A question declined by the model's safeguards is asked again of
      // the fallback model, in the same request.
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      system: instructions,
      messages: messages.map(({ role, text }, i) => ({
        role,
        content:
          i === 0 && records
            ? [
                {
                  type: 'text' as const,
                  text: recordsText(records),
                  // Sent again with every question: read from the cache.
                  cache_control: { type: 'ephemeral' as const },
                },
                { type: 'text' as const, text },
              ]
            : text,
      })),
    },
    { signal },
  )
  for await (const event of stream)
    if (
      event.type === 'content_block_delta' &&
      event.delta.type === 'text_delta'
    )
      yield event.delta.text
  const { stop_reason: reason } = await stream.finalMessage()
  if (reason === 'refusal') return 'refused'
  return reason === 'end_turn' ? 'done' : 'cut'
}
